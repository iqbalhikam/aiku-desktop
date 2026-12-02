use std::collections::HashMap;
use std::ffi::c_void;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

#[derive(Clone, Debug)]
pub struct RawNativeNotification {
    pub id: String,
    pub app_id: String,
    pub app_name: String,
    pub is_whatsapp: bool,
    pub category: &'static str,
    pub sender: String,
    pub body: String,
    pub arrival_time_ms: i64,
}

#[cfg(target_os = "windows")]
extern "system" {
    fn LoadLibraryA(lp_lib_file_name: *const u8) -> *mut c_void;
    fn GetProcAddress(h_module: *mut c_void, lp_proc_name: *const u8) -> *mut c_void;
}

#[cfg(target_os = "windows")]
type SqliteOpenV2 = unsafe extern "system" fn(*const u8, *mut *mut c_void, i32, *const u8) -> i32;
#[cfg(target_os = "windows")]
type SqlitePrepareV2 =
    unsafe extern "system" fn(*mut c_void, *const u8, i32, *mut *mut c_void, *mut *const u8) -> i32;
#[cfg(target_os = "windows")]
type SqliteStep = unsafe extern "system" fn(*mut c_void) -> i32;
#[cfg(target_os = "windows")]
type SqliteColumnInt64 = unsafe extern "system" fn(*mut c_void, i32) -> i64;
#[cfg(target_os = "windows")]
type SqliteColumnBlob = unsafe extern "system" fn(*mut c_void, i32) -> *const u8;
#[cfg(target_os = "windows")]
type SqliteColumnText = unsafe extern "system" fn(*mut c_void, i32) -> *const u8;
#[cfg(target_os = "windows")]
type SqliteColumnBytes = unsafe extern "system" fn(*mut c_void, i32) -> i32;
#[cfg(target_os = "windows")]
type SqliteFinalize = unsafe extern "system" fn(*mut c_void) -> i32;
#[cfg(target_os = "windows")]
type SqliteCloseV2 = unsafe extern "system" fn(*mut c_void) -> i32;

#[cfg(target_os = "windows")]
struct WinSqliteApi {
    open_v2: SqliteOpenV2,
    prepare_v2: SqlitePrepareV2,
    step: SqliteStep,
    column_int64: SqliteColumnInt64,
    column_blob: SqliteColumnBlob,
    column_text: SqliteColumnText,
    column_bytes: SqliteColumnBytes,
    finalize: SqliteFinalize,
    close_v2: SqliteCloseV2,
}

#[cfg(target_os = "windows")]
unsafe impl Send for WinSqliteApi {}
#[cfg(target_os = "windows")]
unsafe impl Sync for WinSqliteApi {}

#[cfg(target_os = "windows")]
static SQLITE_API: OnceLock<Option<WinSqliteApi>> = OnceLock::new();

#[cfg(target_os = "windows")]
fn get_sqlite_api() -> Option<&'static WinSqliteApi> {
    SQLITE_API
        .get_or_init(|| unsafe {
            let hmod = LoadLibraryA(b"winsqlite3.dll\0".as_ptr());
            if hmod.is_null() {
                return None;
            }
            macro_rules! proc {
                ($name:literal, $ty:ty) => {{
                    let p = GetProcAddress(hmod, concat!($name, "\0").as_ptr());
                    if p.is_null() {
                        return None;
                    }
                    std::mem::transmute::<*mut c_void, $ty>(p)
                }};
            }
            Some(WinSqliteApi {
                open_v2: proc!("sqlite3_open_v2", SqliteOpenV2),
                prepare_v2: proc!("sqlite3_prepare_v2", SqlitePrepareV2),
                step: proc!("sqlite3_step", SqliteStep),
                column_int64: proc!("sqlite3_column_int64", SqliteColumnInt64),
                column_blob: proc!("sqlite3_column_blob", SqliteColumnBlob),
                column_text: proc!("sqlite3_column_text", SqliteColumnText),
                column_bytes: proc!("sqlite3_column_bytes", SqliteColumnBytes),
                finalize: proc!("sqlite3_finalize", SqliteFinalize),
                close_v2: proc!("sqlite3_close_v2", SqliteCloseV2),
            })
        })
        .as_ref()
}

struct NotifCacheState {
    sig: String,
    items: Vec<RawNativeNotification>,
    last_badges: HashMap<String, u32>,
}

static NOTIF_CACHE: OnceLock<Mutex<NotifCacheState>> = OnceLock::new();

fn cache_mutex() -> &'static Mutex<NotifCacheState> {
    NOTIF_CACHE.get_or_init(|| {
        Mutex::new(NotifCacheState {
            sig: String::new(),
            items: Vec::new(),
            last_badges: HashMap::new(),
        })
    })
}

fn now_unix_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn filetime_to_unix_ms(raw: i64) -> i64 {
    if raw <= 0 {
        return now_unix_ms();
    }
    if raw > 946_684_800_000 && raw < 7_258_118_400_000 {
        return raw;
    }
    let ms = (raw / 10_000) - 11_644_473_600_000;
    if ms > 946_684_800_000 {
        ms
    } else {
        now_unix_ms()
    }
}

fn is_invisible_dir_mark(c: char) -> bool {
    matches!(
        c,
        '\u{200B}'..='\u{200F}'
            | '\u{202A}'..='\u{202E}'
            | '\u{2066}'..='\u{2069}'
            | '\u{FEFF}'
    )
}

pub fn decode_xml_entities(input: &str) -> String {
    // 1. Unwrap <![CDATA[...]]>
    let mut s = String::with_capacity(input.len());
    let mut rest = input;
    while let Some(start) = rest.find("<![CDATA[") {
        s.push_str(&rest[..start]);
        let after = &rest[start + 9..];
        if let Some(end) = after.find("]]>") {
            s.push_str(&after[..end]);
            rest = &after[end + 3..];
        } else {
            s.push_str(after);
            rest = "";
            break;
        }
    }
    s.push_str(rest);

    // 2. Strip any remaining inner XML tags -> space
    let mut no_tags = String::with_capacity(s.len());
    let mut in_tag = false;
    for ch in s.chars() {
        if ch == '<' {
            in_tag = true;
            no_tags.push(' ');
        } else if ch == '>' {
            in_tag = false;
        } else if !in_tag {
            no_tags.push(ch);
        }
    }

    // 3. Decode XML entities & strip invisible directional controls
    let mut out = String::with_capacity(no_tags.len());
    let bytes = no_tags.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'&' {
            if let Some(semi_rel) = no_tags[i..].find(';') {
                if semi_rel <= 12 {
                    let ent = &no_tags[i + 1..i + semi_rel];
                    let decoded_char = match ent {
                        "amp" => Some('&'),
                        "lt" => Some('<'),
                        "gt" => Some('>'),
                        "quot" => Some('"'),
                        "apos" => Some('\''),
                        "nbsp" => Some(' '),
                        _ if ent.starts_with("#x") || ent.starts_with("#X") => {
                            u32::from_str_radix(&ent[2..], 16)
                                .ok()
                                .and_then(char::from_u32)
                        }
                        _ if ent.starts_with('#') => {
                            ent[1..].parse::<u32>().ok().and_then(char::from_u32)
                        }
                        _ => None,
                    };
                    if let Some(c) = decoded_char {
                        if !is_invisible_dir_mark(c) {
                            out.push(c);
                        }
                        i += semi_rel + 1;
                        continue;
                    }
                }
            }
        }
        let ch = no_tags[i..].chars().next().unwrap_or(' ');
        if !is_invisible_dir_mark(ch) {
            out.push(ch);
        }
        i += ch.len_utf8();
    }

    // 4. Collapse whitespace
    let mut collapsed = String::with_capacity(out.len());
    let mut prev_space = true;
    for ch in out.chars() {
        if ch.is_whitespace() {
            if !prev_space {
                collapsed.push(' ');
                prev_space = true;
            }
        } else {
            collapsed.push(ch);
            prev_space = false;
        }
    }
    collapsed.trim().to_string()
}

fn decode_payload_bytes(buf: &[u8]) -> String {
    if buf.is_empty() {
        return String::new();
    }
    if buf.len() >= 2 && buf[0] == 0xFF && buf[1] == 0xFE {
        let u16s: Vec<u16> = buf[2..]
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .filter(|&u| u != 0)
            .collect();
        return String::from_utf16_lossy(&u16s);
    }
    let sample_len = buf.len().min(64);
    let mut zero_odd = 0usize;
    let mut idx = 1usize;
    while idx < sample_len {
        if buf[idx] == 0 {
            zero_odd += 1;
        }
        idx += 2;
    }
    if sample_len >= 8 && zero_odd >= sample_len / 4 {
        let u16s: Vec<u16> = buf
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .filter(|&u| u != 0)
            .collect();
        return String::from_utf16_lossy(&u16s);
    }
    String::from_utf8_lossy(buf).replace('\0', "")
}

pub fn parse_toast_xml(xml: &str) -> Option<(String, String, String)> {
    let trimmed = xml.trim();
    if trimmed.is_empty() {
        return None;
    }

    let lower = trimmed.to_ascii_lowercase();
    let mut texts: Vec<String> = Vec::new();
    let mut attribution = String::new();

    let mut pos = 0usize;
    while let Some(rel_open) = lower[pos..].find("<text") {
        let open_idx = pos + rel_open;
        let after_name = open_idx + 5;
        if after_name < lower.len() {
            let next_b = lower.as_bytes()[after_name];
            if next_b != b'>'
                && next_b != b' '
                && next_b != b'\t'
                && next_b != b'\r'
                && next_b != b'\n'
                && next_b != b'/'
            {
                pos = after_name;
                continue;
            }
        }
        let Some(rel_gt) = lower[after_name..].find('>') else {
            break;
        };
        let gt_idx = after_name + rel_gt;
        let attrs = &lower[after_name..gt_idx];
        if attrs.ends_with('/') {
            pos = gt_idx + 1;
            continue;
        }
        let content_start = gt_idx + 1;
        let Some(rel_close) = lower[content_start..].find("</text>") else {
            break;
        };
        let close_idx = content_start + rel_close;
        let raw_inner = &trimmed[content_start..close_idx];
        let decoded = decode_xml_entities(raw_inner);
        if !decoded.is_empty() {
            if attrs.contains("placement=\"attribution\"")
                || attrs.contains("placement='attribution'")
            {
                attribution = decoded;
            } else {
                texts.push(decoded);
            }
        }
        pos = close_idx + 7;
    }

    if texts.is_empty() {
        if lower.trim_start().starts_with("<badge") {
            return None;
        }
        let plain = decode_xml_entities(trimmed);
        if plain.chars().count() < 2 {
            return None;
        }
        let clipped: String = plain.chars().take(260).collect();
        return Some(("Notifikasi Sistem".to_string(), clipped, attribution));
    }

    let mut clean_nodes: Vec<String> = Vec::with_capacity(texts.len());
    for node in &texts {
        let nl = node.trim().to_ascii_lowercase();
        let stripped = nl
            .strip_prefix("https://")
            .or_else(|| nl.strip_prefix("http://"))
            .unwrap_or(&nl);
        if stripped == "web.whatsapp.com"
            || stripped == "whatsapp.com"
            || stripped == "web.telegram.org"
        {
            if attribution.is_empty() {
                attribution = node.trim().to_string();
            }
            continue;
        }
        clean_nodes.push(node.clone());
    }

    let final_nodes = if clean_nodes.is_empty() {
        &texts
    } else {
        &clean_nodes
    };
    let sender = final_nodes
        .first()
        .cloned()
        .unwrap_or_else(|| "Notifikasi".to_string());
    let body = if final_nodes.len() > 1 {
        final_nodes[1..].join(" · ")
    } else {
        sender.clone()
    };
    Some((sender, body, attribution))
}

pub fn parse_badge_count(xml: &str) -> Option<u32> {
    let lower = xml.to_ascii_lowercase();
    let badge_idx = lower.find("<badge")?;
    let rest = &lower[badge_idx..];
    let val_idx = rest.find("value=")?;
    let after = rest[val_idx + 6..].trim_start();
    let quote = after.chars().next()?;
    if quote != '"' && quote != '\'' {
        return None;
    }
    let inner = &after[1..];
    let end_q = inner.find(quote)?;
    inner[..end_q].trim().parse::<u32>().ok()
}

pub fn resolve_friendly_app(
    app_id: &str,
    xml_hint: &str,
    attribution: &str,
    sender: &str,
) -> (String, bool, &'static str) {
    let lower = format!("{app_id} {attribution}").to_ascii_lowercase();
    let xml_lower = xml_hint.to_ascii_lowercase();

    let is_wa = lower.contains("whatsapp")
        || lower.contains("5319275a.")
        || xml_lower.contains("web.whatsapp.com")
        || xml_lower.contains("static.whatsapp.net")
        || xml_lower.contains("whatsapp_windows")
        || xml_lower.contains("whatsapp://");

    if is_wa {
        let app_lower = app_id.to_ascii_lowercase();
        let is_web = !app_lower.contains("whatsapp")
            && !app_lower.contains("5319275a.")
            && (xml_lower.contains("web.whatsapp.com")
                || lower.contains("chrome")
                || lower.contains("edge")
                || lower.contains("firefox")
                || lower.contains("brave"));
        return (
            if is_web {
                "WhatsApp Web".to_string()
            } else {
                "WhatsApp".to_string()
            },
            true,
            "whatsapp",
        );
    }

    if lower.contains("telegram") || xml_lower.contains("web.telegram.org") {
        return ("Telegram".to_string(), false, "social");
    }
    if lower.contains("instagram") || xml_lower.contains("instagram.com") {
        return ("Instagram".to_string(), false, "social");
    }
    if lower.contains("discord") || xml_lower.contains("discord.com") {
        return ("Discord".to_string(), false, "social");
    }
    if lower.contains("msteams") || lower.contains("teams") {
        return ("Microsoft Teams".to_string(), false, "social");
    }
    if lower.contains("slack") || xml_lower.contains("slack.com") {
        return ("Slack".to_string(), false, "social");
    }
    if lower.contains("line") && !lower.contains("commandline") {
        return ("LINE".to_string(), false, "social");
    }
    if lower.contains("signal") {
        return ("Signal".to_string(), false, "social");
    }
    if lower.contains("outlook")
        || lower.contains("windowslive.mail")
        || lower.contains("mail")
        || xml_lower.contains("mail.google.com")
    {
        return (
            if xml_lower.contains("mail.google.com") {
                "Gmail".to_string()
            } else {
                "Mail / Outlook".to_string()
            },
            false,
            "social",
        );
    }
    if lower.contains("screensketch") || lower.contains("snippingtool") {
        return ("Snipping Tool".to_string(), false, "system");
    }
    if lower.contains("defender") || lower.contains("securitycenter") {
        return ("Windows Security".to_string(), false, "system");
    }
    if lower.contains("powershell") {
        return ("PowerShell".to_string(), false, "system");
    }
    if let Some(idx) = lower.find("electron.app.") {
        let tail = &app_id[idx + 13..];
        let clean_name = tail
            .split(['!', '.', '_'])
            .next()
            .filter(|s| !s.is_empty())
            .unwrap_or("App");
        return (clean_name.chars().take(24).collect(), false, "system");
    }
    if lower.contains("chrome") {
        let name = if attribution.is_empty() {
            "Google Chrome"
        } else {
            attribution
        };
        return (name.to_string(), false, "system");
    }
    if lower.contains("msedge") || lower.contains("edge") {
        let name = if attribution.is_empty() {
            "Microsoft Edge"
        } else {
            attribution
        };
        return (name.to_string(), false, "system");
    }
    if lower.contains("brave") {
        let name = if attribution.is_empty() {
            "Brave"
        } else {
            attribution
        };
        return (name.to_string(), false, "system");
    }
    if lower.contains("firefox") {
        let name = if attribution.is_empty() {
            "Firefox"
        } else {
            attribution
        };
        return (name.to_string(), false, "system");
    }
    if lower.contains("spotify") {
        return ("Spotify".to_string(), false, "system");
    }

    let without_path = app_id.rsplit('\\').next().unwrap_or(app_id);
    let without_exe = without_path
        .strip_suffix(".exe")
        .or_else(|| without_path.strip_suffix(".EXE"))
        .unwrap_or(without_path);
    let cleaned = without_exe.rsplit('!').next().unwrap_or(without_exe);
    let parts: Vec<&str> = cleaned.split('.').filter(|s| !s.is_empty()).collect();
    let candidate = parts
        .iter()
        .copied()
        .find(|p| {
            !matches!(
                p.to_ascii_lowercase().as_str(),
                "app"
                    | "exe"
                    | "microsoft"
                    | "windows"
                    | "com"
                    | "org"
                    | "net"
                    | "desktop"
                    | "client"
                    | "stable"
            )
        })
        .or_else(|| parts.last().copied())
        .unwrap_or(cleaned);

    let fallback = if !candidate.is_empty() {
        candidate
    } else if !sender.is_empty() {
        sender
    } else {
        "Windows"
    };
    (fallback.chars().take(24).collect(), false, "system")
}

fn stat_sig_part(path: &Path) -> (u128, u64) {
    match fs::metadata(path) {
        Ok(m) => {
            let ms = m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
                .map(|d| d.as_millis())
                .unwrap_or(0);
            (ms, m.len())
        }
        Err(_) => (0, 0),
    }
}

fn wpn_dir_path() -> Option<PathBuf> {
    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let p = PathBuf::from(local)
            .join("Microsoft")
            .join("Windows")
            .join("Notifications");
        if p.exists() {
            return Some(p);
        }
    }
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let p = PathBuf::from(profile)
            .join("AppData")
            .join("Local")
            .join("Microsoft")
            .join("Windows")
            .join("Notifications");
        if p.exists() {
            return Some(p);
        }
    }
    None
}

fn copy_wpn_snapshot(wpn_dir: &Path) -> Option<PathBuf> {
    let snap_dir = std::env::temp_dir().join("aiku-wpn-native");
    fs::create_dir_all(&snap_dir).ok()?;
    let snap_db = snap_dir.join("wpndatabase.db");
    let snap_wal = snap_dir.join("wpndatabase.db-wal");
    let snap_shm = snap_dir.join("wpndatabase.db-shm");

    fs::copy(wpn_dir.join("wpndatabase.db"), &snap_db).ok()?;
    if fs::copy(wpn_dir.join("wpndatabase.db-wal"), &snap_wal).is_err() {
        let _ = fs::remove_file(&snap_wal);
    }
    if fs::copy(wpn_dir.join("wpndatabase.db-shm"), &snap_shm).is_err() {
        let _ = fs::remove_file(&snap_shm);
    }
    Some(snap_db)
}

#[cfg(target_os = "windows")]
pub fn poll_wpn_notifications_native(limit: usize) -> Option<Vec<RawNativeNotification>> {
    let api = get_sqlite_api()?;
    let wpn_dir = wpn_dir_path()?;
    let db_path = wpn_dir.join("wpndatabase.db");
    if !db_path.exists() {
        return None;
    }

    let safe_limit = limit.clamp(1, 60);
    let (db_ms, db_len) = stat_sig_part(&db_path);
    let (wal_ms, wal_len) = stat_sig_part(&wpn_dir.join("wpndatabase.db-wal"));
    let (shm_ms, _) = stat_sig_part(&wpn_dir.join("wpndatabase.db-shm"));
    let sig = format!("{db_ms}:{db_len}:{wal_ms}:{wal_len}:{shm_ms}");

    if let Ok(guard) = cache_mutex().lock() {
        if guard.sig == sig && !guard.items.is_empty() {
            return Some(guard.items.iter().take(safe_limit).cloned().collect());
        }
    }

    let target_db = copy_wpn_snapshot(&wpn_dir).unwrap_or_else(|| db_path.clone());
    let mut path_bytes = target_db.to_string_lossy().into_owned().into_bytes();
    path_bytes.push(0);

    unsafe {
        let mut db_ptr: *mut c_void = std::ptr::null_mut();
        // SQLITE_OPEN_READWRITE (2) pada salinan temp agar WAL di-replay sempurna; fallback READONLY (1)
        let rc_open = (api.open_v2)(
            path_bytes.as_ptr(),
            &mut db_ptr,
            0x0000_0002,
            std::ptr::null(),
        );
        if rc_open != 0 || db_ptr.is_null() {
            let rc_ro = (api.open_v2)(
                path_bytes.as_ptr(),
                &mut db_ptr,
                0x0000_0001,
                std::ptr::null(),
            );
            if rc_ro != 0 || db_ptr.is_null() {
                if !db_ptr.is_null() {
                    let _ = (api.close_v2)(db_ptr);
                }
                return None;
            }
        }

        let sql = b"SELECT n.Id, n.[Order], n.ArrivalTime, COALESCE(n.DataVersion, 0), LOWER(COALESCE(n.Type, 'toast')), COALESCE(h.PrimaryId, ''), n.Payload FROM Notification n LEFT JOIN NotificationHandler h ON n.HandlerId = h.RecordId WHERE n.Payload IS NOT NULL AND LOWER(COALESCE(n.Type, 'toast')) IN ('toast', 'toastcondensed', 'actioncenter', 'raw', 'badge') ORDER BY n.[Order] DESC LIMIT 80\0";
        let mut stmt_ptr: *mut c_void = std::ptr::null_mut();
        let rc_prep = (api.prepare_v2)(
            db_ptr,
            sql.as_ptr(),
            (sql.len() - 1) as i32,
            &mut stmt_ptr,
            std::ptr::null_mut(),
        );
        if rc_prep != 0 || stmt_ptr.is_null() {
            let _ = (api.close_v2)(db_ptr);
            return None;
        }

        let mut parsed_items: Vec<RawNativeNotification> = Vec::new();
        let mut latest_wa_toast_ms: i64 = 0;
        let mut badge_candidates: Vec<(String, String, String, bool, &'static str, u32, i64)> =
            Vec::new();

        // SQLITE_ROW == 100
        while (api.step)(stmt_ptr) == 100 {
            let id_val = (api.column_int64)(stmt_ptr, 0);
            let ord_val = (api.column_int64)(stmt_ptr, 1);
            let arr_raw = (api.column_int64)(stmt_ptr, 2);
            let ver_val = (api.column_int64)(stmt_ptr, 3);

            let type_str = {
                let p = (api.column_text)(stmt_ptr, 4);
                let n = (api.column_bytes)(stmt_ptr, 4);
                if !p.is_null() && n > 0 {
                    String::from_utf8_lossy(std::slice::from_raw_parts(p, n as usize)).into_owned()
                } else {
                    "toast".to_string()
                }
            };

            let app_id = {
                let p = (api.column_text)(stmt_ptr, 5);
                let n = (api.column_bytes)(stmt_ptr, 5);
                if !p.is_null() && n > 0 {
                    String::from_utf8_lossy(std::slice::from_raw_parts(p, n as usize)).into_owned()
                } else {
                    String::new()
                }
            };

            let xml = {
                let p = (api.column_blob)(stmt_ptr, 6);
                let n = (api.column_bytes)(stmt_ptr, 6);
                if !p.is_null() && n > 0 {
                    decode_payload_bytes(std::slice::from_raw_parts(p, n as usize))
                } else {
                    String::new()
                }
            };

            if xml.is_empty() {
                continue;
            }

            let arrival_ms = filetime_to_unix_ms(arr_raw);

            if type_str == "badge" {
                if let Some(cnt) = parse_badge_count(&xml) {
                    let (app_name, is_wa, cat) = resolve_friendly_app(&app_id, &xml, "", "");
                    if is_wa || cat == "social" {
                        badge_candidates.push((
                            format!("wpn-badge-{app_name}-{cnt}-{ord_val}"),
                            app_id,
                            app_name,
                            is_wa,
                            cat,
                            cnt,
                            arrival_ms,
                        ));
                    }
                }
                continue;
            }

            let Some((sender, body, attribution)) = parse_toast_xml(&xml) else {
                continue;
            };
            let (app_name, is_wa, cat) = resolve_friendly_app(&app_id, &xml, &attribution, &sender);
            if is_wa && arrival_ms > latest_wa_toast_ms {
                latest_wa_toast_ms = arrival_ms;
            }

            parsed_items.push(RawNativeNotification {
                id: format!("wpn-{id_val}-{ord_val}-{arr_raw}-{ver_val}"),
                app_id,
                app_name,
                is_whatsapp: is_wa,
                category: cat,
                sender: sender.chars().take(80).collect(),
                body: body.chars().take(260).collect(),
                arrival_time_ms: arrival_ms,
            });
        }

        let _ = (api.finalize)(stmt_ptr);
        let _ = (api.close_v2)(db_ptr);

        if let Ok(mut guard) = cache_mutex().lock() {
            for (b_id, b_app_id, b_app_name, b_is_wa, b_cat, b_cnt, b_ms) in badge_candidates {
                let prev = guard.last_badges.insert(b_app_name.clone(), b_cnt);
                let no_recent_wa_toast = !b_is_wa || b_ms > latest_wa_toast_ms + 3000;
                if b_cnt > 0 {
                    if let Some(prev_cnt) = prev {
                        if b_cnt > prev_cnt && no_recent_wa_toast {
                            parsed_items.push(RawNativeNotification {
                                id: b_id,
                                app_id: b_app_id,
                                app_name: b_app_name.clone(),
                                is_whatsapp: b_is_wa,
                                category: b_cat,
                                sender: b_app_name,
                                body: format!(
                                    "{b_cnt} pesan belum dibaca (+{} pesan baru)",
                                    b_cnt - prev_cnt
                                ),
                                arrival_time_ms: b_ms,
                            });
                        }
                    }
                }
            }

            parsed_items.sort_by(|a, b| b.arrival_time_ms.cmp(&a.arrival_time_ms));
            guard.sig = sig;
            guard.items = parsed_items.clone();
        }

        Some(parsed_items.into_iter().take(safe_limit).collect())
    }
}

#[cfg(not(target_os = "windows"))]
pub fn poll_wpn_notifications_native(_limit: usize) -> Option<Vec<RawNativeNotification>> {
    None
}
