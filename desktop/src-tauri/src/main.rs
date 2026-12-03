#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::io::{BufRead, BufReader, Write};
use std::path::PathBuf;
use std::process::{Child, ChildStdin, ChildStdout, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

mod win_notif;

/// Saklar global pelacakan kursor layar penuh untuk Mini Companion (dimatikan saat companion off).
static COMPANION_TRACKING: AtomicBool = AtomicBool::new(true);

/// Payload posisi kursor global relatif terhadap kanvas island (logical px).
#[derive(Clone, Copy, Serialize)]
struct GlobalCursorPayload {
    x: f64,
    y: f64,
    sw: f64,
    sh: f64,
}
use tauri::{
    Emitter, LogicalSize, Manager, PhysicalPosition, PhysicalSize, RunEvent, State, WebviewUrl,
    WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_updater::UpdaterExt;
use tokio::sync::oneshot;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[cfg(target_os = "windows")]
#[repr(C)]
struct WinPoint {
    x: i32,
    y: i32,
}

#[cfg(target_os = "windows")]
#[repr(C)]
struct WinRect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}

#[cfg(target_os = "windows")]
type Hwnd = *mut std::ffi::c_void;

#[cfg(target_os = "windows")]
extern "system" {
    fn GetAsyncKeyState(vkey: i32) -> i16;
    fn GetCursorPos(lp_point: *mut WinPoint) -> i32;
    fn GetSystemMetrics(n_index: i32) -> i32;
    fn IsWindowVisible(hwnd: Hwnd) -> i32;
    fn GetWindowRect(hwnd: Hwnd, lp_rect: *mut WinRect) -> i32;
    fn GetDpiForWindow(hwnd: Hwnd) -> u32;
    fn SetWindowDisplayAffinity(hwnd: Hwnd, dw_affinity: u32) -> i32;
    fn GetCurrentProcess() -> Hwnd;
    fn SetProcessWorkingSetSize(
        h_process: Hwnd,
        dw_minimum_working_set_size: usize,
        dw_maximum_working_set_size: usize,
    ) -> i32;
}

#[cfg(target_os = "windows")]
const WDA_NONE: u32 = 0x0000_0000;
#[cfg(target_os = "windows")]
const WDA_EXCLUDEFROMCAPTURE: u32 = 0x0000_0011;

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
struct ScreenRegion {
    x: i32,
    y: i32,
    width: i32,
    height: i32,
}

#[derive(Clone, Debug, Serialize)]
struct DroppedFilePayload {
    name: String,
    base64: String,
    size_bytes: u64,
    mime_hint: String,
}

fn encode_base64_bytes(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    let mut i = 0;
    while i + 3 <= input.len() {
        let n = ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8) | (input[i + 2] as u32);
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(TABLE[((n >> 6) & 63) as usize] as char);
        out.push(TABLE[(n & 63) as usize] as char);
        i += 3;
    }
    let rem = input.len() - i;
    if rem == 1 {
        let n = (input[i] as u32) << 16;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push('=');
        out.push('=');
    } else if rem == 2 {
        let n = ((input[i] as u32) << 16) | ((input[i + 1] as u32) << 8);
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        out.push(TABLE[((n >> 6) & 63) as usize] as char);
        out.push('=');
    }
    out
}

fn infer_mime_from_ext(ext: &str) -> &'static str {
    match ext {
        "pdf" => "application/pdf",
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "docx" => "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "doc" => "application/msword",
        "pptx" => "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        "ppt" => "application/vnd.ms-powerpoint",
        "xlsx" => "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "xls" => "application/vnd.ms-excel",
        "csv" => "text/csv",
        "html" | "htm" => "text/html",
        "txt" | "md" | "log" => "text/plain",
        "json" => "application/json",
        _ => "application/octet-stream",
    }
}

const CANVAS_WIDTH: f64 = 1200.0;
const CANVAS_HEIGHT: f64 = 720.0;

#[derive(Clone, Copy)]
struct HitBox {
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
    toast_left: f64,
    toast_top: f64,
    toast_right: f64,
    toast_bottom: f64,
    has_toast: bool,
    dragging: bool,
}

impl Default for HitBox {
    fn default() -> Self {
        Self {
            left: (CANVAS_WIDTH - 310.0) / 2.0,
            top: 0.0,
            right: (CANVAS_WIDTH + 310.0) / 2.0,
            bottom: 40.0,
            toast_left: 0.0,
            toast_top: 0.0,
            toast_right: 0.0,
            toast_bottom: 0.0,
            has_toast: false,
            dragging: false,
        }
    }
}

#[derive(Serialize)]
struct RpcRequest<'a> {
    id: u64,
    method: &'a str,
    params: Value,
}

#[derive(Clone, Serialize)]
struct StreamChunkEvent {
    id: u64,
    chunk: String,
}

#[derive(Clone, Serialize)]
struct AudioChunkEvent {
    id: u64,
    audio: String,
}

type PendingRpcMap = Arc<Mutex<HashMap<u64, oneshot::Sender<Result<Value, String>>>>>;

struct NodeRpcProcess {
    child: Child,
    stdin: ChildStdin,
}

impl NodeRpcProcess {
    fn is_alive(&mut self) -> bool {
        matches!(self.child.try_wait(), Ok(None))
    }

    fn kill_now(&mut self) {
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

impl Drop for NodeRpcProcess {
    fn drop(&mut self) {
        self.kill_now();
    }
}

struct NodeRpcBridge {
    proc: Mutex<Option<NodeRpcProcess>>,
    pending: PendingRpcMap,
}

impl NodeRpcBridge {
    fn new() -> Self {
        Self {
            proc: Mutex::new(None),
            pending: Arc::new(Mutex::new(HashMap::new())),
        }
    }

    fn spawn_reader_thread(
        stdout: ChildStdout,
        pending: PendingRpcMap,
        app_handle: tauri::AppHandle,
    ) {
        let _ = std::thread::Builder::new()
            .name("aiku-rpc-reader".into())
            .spawn(move || {
                let mut reader = BufReader::with_capacity(64 * 1024, stdout);
                let mut line = String::with_capacity(4096);

                loop {
                    line.clear();
                    let bytes = match reader.read_line(&mut line) {
                        Ok(n) => n,
                        Err(_) => 0,
                    };
                    if bytes == 0 {
                        break;
                    }

                    let trimmed = line.trim();
                    if trimmed.is_empty() {
                        continue;
                    }

                    let raw_val: Value = match serde_json::from_str(trimmed) {
                        Ok(v) => v,
                        Err(_) => continue,
                    };

                    let req_id = raw_val.get("id").and_then(|v| v.as_u64()).unwrap_or(0);

                    if let Some(chunk) = raw_val.get("stream").and_then(|v| v.as_str()) {
                        let _ = app_handle.emit(
                            "ai-chat-chunk",
                            StreamChunkEvent {
                                id: req_id,
                                chunk: chunk.to_string(),
                            },
                        );
                        continue;
                    }

                    if let Some(audio_b64) = raw_val.get("audio").and_then(|v| v.as_str()) {
                        let _ = app_handle.emit(
                            "ai-audio-chunk",
                            AudioChunkEvent {
                                id: req_id,
                                audio: audio_b64.to_string(),
                            },
                        );
                        continue;
                    }

                    if req_id == 0 {
                        continue;
                    }

                    let waiter = pending.lock().ok().and_then(|mut map| map.remove(&req_id));
                    if let Some(tx) = waiter {
                        let ok = raw_val.get("ok").and_then(|v| v.as_bool()).unwrap_or(false);
                        if ok {
                            let res = raw_val.get("result").cloned().unwrap_or(Value::Null);
                            let _ = tx.send(Ok(res));
                        } else {
                            let err_msg = raw_val
                                .get("error")
                                .and_then(|v| v.as_str())
                                .unwrap_or("Terjadi kesalahan tidak diketahui pada runtime.")
                                .to_string();
                            let _ = tx.send(Err(err_msg));
                        }
                    }
                }

                // Jika proses sidecar mati/tertutup, lepaskan seluruh request yang sedang menunggu
                if let Ok(mut map) = pending.lock() {
                    for (_, tx) in map.drain() {
                        let _ = tx.send(Err(
                            "Node.js sidecar menutup koneksi secara tak terduga.".to_string()
                        ));
                    }
                }
            });
    }

    fn spawn_worker_process(
        app_handle: &tauri::AppHandle,
        pending: &PendingRpcMap,
    ) -> Result<NodeRpcProcess, String> {
        let project_root = resolve_project_root()?;
        let worker_script = project_root.join("dist").join("rpc").join("worker.js");

        if !worker_script.exists() {
            return Err(format!(
                "Worker Node.js tidak ditemukan di {}. Jalankan `npm run build` terlebih dahulu.",
                worker_script.display()
            ));
        }

        let mut cmd = Command::new("node");
        cmd.arg("--max-old-space-size=256")
            .arg(&worker_script)
            .current_dir(&project_root)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::inherit());

        if let Ok(exe_path) = std::env::current_exe() {
            cmd.env("AIKU_TAURI_EXE", exe_path);
        }

        #[cfg(target_os = "windows")]
        cmd.creation_flags(CREATE_NO_WINDOW);

        let mut child = cmd
            .spawn()
            .map_err(|e| format!("Gagal menjalankan Node.js sidecar: {e}"))?;

        let stdin = child
            .stdin
            .take()
            .ok_or_else(|| "Gagal membuka stdin Node.js sidecar".to_string())?;
        let stdout = child
            .stdout
            .take()
            .ok_or_else(|| "Gagal membuka stdout Node.js sidecar".to_string())?;

        Self::spawn_reader_thread(stdout, Arc::clone(pending), app_handle.clone());

        Ok(NodeRpcProcess { child, stdin })
    }

    fn ensure_started(&self, app_handle: &tauri::AppHandle) -> Result<(), String> {
        let mut guard = self
            .proc
            .lock()
            .map_err(|_| "Gagal mengunci state Node.js sidecar.".to_string())?;

        let needs_spawn = match guard.as_mut() {
            Some(p) => !p.is_alive(),
            None => true,
        };

        if needs_spawn {
            *guard = Some(Self::spawn_worker_process(app_handle, &self.pending)?);
        }
        Ok(())
    }

    async fn call(
        &self,
        id: u64,
        method: &str,
        params: Value,
        app_handle: &tauri::AppHandle,
    ) -> Result<Value, String> {
        let req = RpcRequest { id, method, params };
        let mut line =
            serde_json::to_string(&req).map_err(|e| format!("Gagal serialisasi JSON-RPC: {e}"))?;
        line.push('\n');

        let (tx, rx) = oneshot::channel();
        {
            let mut map = self
                .pending
                .lock()
                .map_err(|_| "Gagal mengunci antrean RPC.".to_string())?;
            map.insert(id, tx);
        }

        let write_res = {
            let mut guard = match self.proc.lock() {
                Ok(g) => g,
                Err(_) => {
                    if let Ok(mut map) = self.pending.lock() {
                        map.remove(&id);
                    }
                    return Err("Gagal mengunci stdin Node.js sidecar.".to_string());
                }
            };

            let needs_spawn = match guard.as_mut() {
                Some(p) => !p.is_alive(),
                None => true,
            };

            if needs_spawn {
                match Self::spawn_worker_process(app_handle, &self.pending) {
                    Ok(proc) => *guard = Some(proc),
                    Err(err) => {
                        if let Ok(mut map) = self.pending.lock() {
                            map.remove(&id);
                        }
                        return Err(err);
                    }
                }
            }

            let proc = match guard.as_mut() {
                Some(p) => p,
                None => {
                    if let Ok(mut map) = self.pending.lock() {
                        map.remove(&id);
                    }
                    return Err("Node.js sidecar tidak tersedia.".to_string());
                }
            };

            proc.stdin
                .write_all(line.as_bytes())
                .and_then(|_| proc.stdin.flush())
                .map_err(|e| format!("Gagal mengirim request ke Node.js sidecar: {e}"))
        };

        if let Err(err) = write_res {
            if let Ok(mut map) = self.pending.lock() {
                map.remove(&id);
            }
            return Err(err);
        }

        rx.await
            .map_err(|_| "Koneksi RPC terputus sebelum respons diterima.".to_string())?
    }

    fn shutdown(&self) {
        if let Ok(mut guard) = self.proc.lock() {
            if let Some(mut p) = guard.take() {
                p.kill_now();
            }
        }
    }
}

struct AppState {
    bridge: Arc<NodeRpcBridge>,
    hotkey_vks: Arc<Mutex<Vec<i32>>>,
    hit_box: Arc<Mutex<HitBox>>,
    region_waiter: Mutex<Option<oneshot::Sender<Option<ScreenRegion>>>>,
    next_id: AtomicU64,
}

fn resolve_project_root() -> Result<PathBuf, String> {
    if let Ok(cwd) = std::env::current_dir() {
        if cwd.join("dist").join("rpc").join("worker.js").exists() {
            return Ok(cwd);
        }
    }

    let manifest_dir = PathBuf::from(env!("CARGO_MANIFEST_DIR"));
    if let Some(root) = manifest_dir.parent().and_then(|p| p.parent()) {
        if root.join("dist").join("rpc").join("worker.js").exists() {
            return Ok(root.to_path_buf());
        }
    }

    if let Ok(exe_path) = std::env::current_exe() {
        for ancestor in exe_path.ancestors().skip(1) {
            if ancestor.join("dist").join("rpc").join("worker.js").exists() {
                return Ok(ancestor.to_path_buf());
            }
        }
    }

    if let Ok(profile) = std::env::var("USERPROFILE") {
        let base = PathBuf::from(profile);
        let candidates = [
            base.join("OneDrive").join("Desktop").join("aiKu"),
            base.join("Desktop").join("aiKu"),
            base.join("Documents").join("aiKu"),
            base.join("aiKu"),
        ];
        for cand in candidates {
            if cand.join("dist").join("rpc").join("worker.js").exists() {
                return Ok(cand);
            }
        }
    }

    Err("Tidak dapat menemukan root proyek aiKu (dist/rpc/worker.js). Jalankan `npm run build` terlebih dahulu.".to_string())
}

fn center_top_window(window: &tauri::WebviewWindow, width: f64, height: f64) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());

    let Some(mon) = monitor else {
        let _ = window.set_size(LogicalSize::new(width, height));
        let _ = window.set_position(PhysicalPosition::new(0, 0));
        return;
    };

    let scale = mon.scale_factor().max(0.5);
    let mon_pos = mon.position();
    let mon_size = mon.size();

    // Hitung ukuran fisik tepat sesuai DPI monitor (terkunci tidak melebihi dimensi layar pada scale 100%-250%)
    let min_phys_w = (220.0 * scale).round() as u32;
    let min_phys_h = (44.0 * scale).round() as u32;
    let target_phys_w = ((width * scale).round() as u32)
        .min(mon_size.width)
        .max(min_phys_w.min(mon_size.width));
    let target_phys_h = ((height * scale).round() as u32)
        .min(mon_size.height)
        .max(min_phys_h.min(mon_size.height));

    let _ = window.set_size(PhysicalSize::new(target_phys_w, target_phys_h));

    // Baca ulang outer_size fisik aktual agar koordinat X selalu 100% presisi di tengah atas layar
    let actual_phys_w = window
        .outer_size()
        .map(|s| s.width)
        .unwrap_or(target_phys_w);

    let centered_x = mon_pos.x + ((mon_size.width as i32 - actual_phys_w as i32) / 2);
    let top_y = mon_pos.y;
    let _ = window.set_position(PhysicalPosition::new(centered_x, top_y));
}

fn parse_key_token_to_vk(token: &str) -> Option<i32> {
    let upper = token.trim().to_uppercase();
    match upper.as_str() {
        "CTRL" | "CONTROL" => Some(0x11),
        "ALT" | "MENU" => Some(0x12),
        "SHIFT" => Some(0x10),
        "WIN" | "META" | "SUPER" => Some(0x5B),
        "SPACE" | "SPACEBAR" => Some(0x20),
        "TAB" => Some(0x09),
        "ENTER" | "RETURN" => Some(0x0D),
        "ESC" | "ESCAPE" => Some(0x1B),
        "BACKSPACE" => Some(0x08),
        "INSERT" | "INS" => Some(0x2D),
        "DELETE" | "DEL" => Some(0x2E),
        "HOME" => Some(0x24),
        "END" => Some(0x23),
        "PAGEUP" | "PGUP" => Some(0x21),
        "PAGEDOWN" | "PGDN" => Some(0x22),
        "UP" | "ARROWUP" => Some(0x26),
        "DOWN" | "ARROWDOWN" => Some(0x28),
        "LEFT" | "ARROWLEFT" => Some(0x25),
        "RIGHT" | "ARROWRIGHT" => Some(0x27),
        "BACKQUOTE" | "`" | "TILDE" => Some(0xC0),
        "F1" => Some(0x70),
        "F2" => Some(0x71),
        "F3" => Some(0x72),
        "F4" => Some(0x73),
        "F5" => Some(0x74),
        "F6" => Some(0x75),
        "F7" => Some(0x76),
        "F8" => Some(0x77),
        "F9" => Some(0x78),
        "F10" => Some(0x79),
        "F11" => Some(0x7A),
        "F12" => Some(0x7B),
        _ => {
            let bytes = upper.as_bytes();
            if bytes.len() == 1 {
                let b = bytes[0];
                if (b'A'..=b'Z').contains(&b) || (b'0'..=b'9').contains(&b) {
                    return Some(b as i32);
                }
            }
            None
        }
    }
}

fn parse_hotkey_to_vks(hotkey: &str) -> Vec<i32> {
    let mut vks = Vec::new();
    for part in hotkey.split('+') {
        if let Some(vk) = parse_key_token_to_vk(part) {
            if !vks.contains(&vk) {
                vks.push(vk);
            }
            if vks.len() >= 3 {
                break;
            }
        }
    }
    vks
}

fn load_initial_hotkey_vks() -> Vec<i32> {
    if let Ok(root) = resolve_project_root() {
        let cfg_path = root.join("aiku.config.json");
        if let Ok(content) = std::fs::read_to_string(cfg_path) {
            if let Ok(json) = serde_json::from_str::<Value>(&content) {
                if let Some(hk) = json.get("hotkey").and_then(|v| v.as_str()) {
                    let parsed = parse_hotkey_to_vks(hk);
                    if !parsed.is_empty() {
                        return parsed;
                    }
                }
            }
        }
    }
    vec![0x12, 0x20]
}

/// Global Custom Hotkey + Zero-Marshal Direct Win32 Hit-Testing Daemon.
/// Membaca posisi HWND & DPI langsung via Win32 kernel/user32 tanpa me-marshal ke UI thread utama,
/// serta menurunkan frekuensi tidur secara adaptif saat kursor jauh dari Dynamic Island.
#[cfg(target_os = "windows")]
fn spawn_island_daemon(
    app_handle: tauri::AppHandle,
    main_hwnd_raw: usize,
    hotkey_vks: Arc<Mutex<Vec<i32>>>,
    hit_box: Arc<Mutex<HitBox>>,
) {
    let _ = std::thread::Builder::new()
        .name("aiku-island-daemon".into())
        .spawn(move || {
            const MODIFIERS: [i32; 3] = [0x11, 0x12, 0x10]; // Ctrl, Alt, Shift
            let mut was_triggered = false;
            let mut last_ignore_cursor: Option<bool> = None;
            let mut last_in_island = false;
            let mut prev_mouse_down = false;
            let mut sleep_ms: u64 = 32;
            let mut last_display_sig: (i32, i32, u32) = (0, 0, 0);
            let mut last_cursor_pt: (i32, i32) = (i32::MIN, i32::MIN);
            let mut last_cursor_emit = Instant::now();

            loop {
                std::thread::sleep(Duration::from_millis(sleep_ms));

                // 1. Cek Global Custom Hotkey (1-3 tombol) tanpa alokasi Vec bila tidak ditekan
                let hotkey_fired = if let Ok(guard) = hotkey_vks.lock() {
                    if guard.is_empty() {
                        was_triggered = false;
                        false
                    } else {
                        let all_pressed = guard
                            .iter()
                            .all(|&vk| unsafe { (GetAsyncKeyState(vk) as u16 & 0x8000) != 0 });
                        let extra_mod_down = all_pressed
                            && MODIFIERS.iter().any(|&m| {
                                !guard.contains(&m)
                                    && unsafe { (GetAsyncKeyState(m) as u16 & 0x8000) != 0 }
                            });
                        if all_pressed && !extra_mod_down {
                            if !was_triggered {
                                was_triggered = true;
                                true
                            } else {
                                false
                            }
                        } else {
                            was_triggered = false;
                            false
                        }
                    }
                } else {
                    false
                };

                if hotkey_fired {
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let hwnd = main_hwnd_raw as Hwnd;
                        let is_vis = if !hwnd.is_null() {
                            unsafe { IsWindowVisible(hwnd) != 0 }
                        } else {
                            window.is_visible().unwrap_or(false)
                        };
                        if !is_vis {
                            center_top_window(&window, CANVAS_WIDTH, CANVAS_HEIGHT);
                            let _ = window.show();
                        }
                        let _ = window.emit("island-toggle-auto-hide", ());
                    }
                }

                // 2. Zero-Marshal Pixel-Exact Hit-Testing via Direct Win32 HWND
                let hwnd = main_hwnd_raw as Hwnd;
                if hwnd.is_null() {
                    sleep_ms = 50;
                    continue;
                }

                if unsafe { IsWindowVisible(hwnd) } == 0 {
                    last_ignore_cursor = None;
                    last_in_island = false;
                    sleep_ms = 48;
                    continue;
                }

                let mut pt = WinPoint { x: 0, y: 0 };
                let mut rect = WinRect {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if unsafe { GetCursorPos(&mut pt) } == 0
                    || unsafe { GetWindowRect(hwnd, &mut rect) } == 0
                {
                    sleep_ms = 40;
                    continue;
                }

                let dpi = unsafe { GetDpiForWindow(hwnd) };
                let scale = if dpi > 0 { dpi as f64 / 96.0 } else { 1.0 };

                // Jika resolusi layar atau DPI scale Windows berubah (mis. 100% <-> 125% <-> 150%),
                // otomatis posisikan ulang Dynamic Island tepat di tengah atas layar!
                let cur_sig = unsafe { (GetSystemMetrics(0), GetSystemMetrics(1), dpi) };
                if cur_sig != last_display_sig {
                    let was_initialized = last_display_sig != (0, 0, 0);
                    last_display_sig = cur_sig;
                    if was_initialized {
                        if let Some(window) = app_handle.get_webview_window("main") {
                            center_top_window(&window, CANVAS_WIDTH, CANVAS_HEIGHT);
                        }
                    }
                }

                let rel_x = (pt.x - rect.left) as f64 / scale;
                let rel_y = (pt.y - rect.top) as f64 / scale;

                let hb = hit_box.lock().map(|g| *g).unwrap_or_default();

                let ear_pad = if (0.0..=17.0).contains(&rel_y) {
                    16.0
                } else {
                    0.0
                };

                let in_island = rel_x >= (hb.left - ear_pad)
                    && rel_x <= (hb.right + ear_pad)
                    && rel_y >= hb.top.min(0.0)
                    && rel_y <= hb.bottom;

                let in_toast = hb.has_toast
                    && rel_x >= hb.toast_left
                    && rel_x <= hb.toast_right
                    && rel_y >= hb.toast_top
                    && rel_y <= hb.toast_bottom;

                if in_island != last_in_island {
                    last_in_island = in_island;
                    if let Some(window) = app_handle.get_webview_window("main") {
                        if in_island {
                            let _ = window.emit("island-cursor-enter", ());
                        } else {
                            let _ = window.emit("island-cursor-leave", ());
                        }
                    }
                }

                // Broadcast posisi kursor layar penuh (hanya bila bergerak, maks ~30 Hz) agar
                // Mini Companion bisa mengikuti kursor di SELURUH layar, bukan cuma di area island.
                if COMPANION_TRACKING.load(Ordering::Relaxed)
                    && (pt.x, pt.y) != last_cursor_pt
                    && last_cursor_emit.elapsed() >= Duration::from_millis(30)
                {
                    last_cursor_pt = (pt.x, pt.y);
                    last_cursor_emit = Instant::now();
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let _ = window.emit(
                            "global-cursor",
                            GlobalCursorPayload {
                                x: rel_x,
                                y: rel_y,
                                sw: cur_sig.0 as f64 / scale,
                                sh: cur_sig.1 as f64 / scale,
                            },
                        );
                    }
                }

                let interactive = hb.dragging || in_island || in_toast;
                let should_ignore = !interactive;

                if last_ignore_cursor != Some(should_ignore) {
                    if let Some(window) = app_handle.get_webview_window("main") {
                        if window.set_ignore_cursor_events(should_ignore).is_ok() {
                            last_ignore_cursor = Some(should_ignore);
                        }
                    }
                }

                let mouse_down = unsafe {
                    ((GetAsyncKeyState(0x01) as u16 & 0x8000) != 0)
                        || ((GetAsyncKeyState(0x02) as u16 & 0x8000) != 0)
                };
                if mouse_down && !prev_mouse_down && !interactive {
                    if let Some(window) = app_handle.get_webview_window("main") {
                        let _ = window.emit("island-blur", ());
                        if COMPANION_TRACKING.load(Ordering::Relaxed) {
                            let _ = window.emit(
                                "global-cursor-click",
                                GlobalCursorPayload {
                                    x: rel_x,
                                    y: rel_y,
                                    sw: cur_sig.0 as f64 / scale,
                                    sh: cur_sig.1 as f64 / scale,
                                },
                            );
                        }
                    }
                }
                prev_mouse_down = mouse_down;

                // Frekuensi adaptif: 16ms (60Hz) hanya saat kursor dekat/di dalam Dynamic Island;
                // 40ms (~25Hz) saat kursor sedang bekerja jauh di bawah pada aplikasi lain.
                let max_active_bottom = if hb.has_toast {
                    hb.bottom.max(hb.toast_bottom)
                } else {
                    hb.bottom
                };
                let near_island = interactive
                    || (rel_y >= -24.0
                        && rel_y <= max_active_bottom + 84.0
                        && rel_x >= hb.left - 90.0
                        && rel_x <= hb.right + 90.0);
                sleep_ms = if near_island { 16 } else { 40 };
            }
        });
}

#[tauri::command]
async fn rpc_call(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    method: String,
    params: Option<Value>,
    req_id: Option<u64>,
) -> Result<Value, String> {
    let id = req_id
        .filter(|&x| x > 0)
        .unwrap_or_else(|| state.next_id.fetch_add(1, Ordering::Relaxed));
    let payload_params = params.unwrap_or_else(|| Value::Object(Default::default()));
    state.bridge.call(id, &method, payload_params, &app).await
}

#[tauri::command]
fn hide_island(app: tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.hide();
    }
}

#[tauri::command]
fn resize_island(_app: tauri::AppHandle, _width: f64, _height: f64) {}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
fn update_hit_box(
    state: State<'_, AppState>,
    left: f64,
    top: f64,
    right: f64,
    bottom: f64,
    toast_left: f64,
    toast_top: f64,
    toast_right: f64,
    toast_bottom: f64,
    has_toast: bool,
    dragging: bool,
) {
    if let Ok(mut guard) = state.hit_box.lock() {
        *guard = HitBox {
            left,
            top,
            right,
            bottom,
            toast_left,
            toast_top,
            toast_right,
            toast_bottom,
            has_toast,
            dragging,
        };
    }
}

#[tauri::command]
fn set_global_hotkey(state: State<'_, AppState>, hotkey: String) -> Result<String, String> {
    let vks = parse_hotkey_to_vks(&hotkey);
    if vks.is_empty() || vks.len() > 3 {
        return Err("Hotkey harus terdiri dari 1 hingga 3 tombol yang valid.".to_string());
    }
    let mut guard = state
        .hotkey_vks
        .lock()
        .map_err(|_| "Gagal memperbarui hotkey global.".to_string())?;
    *guard = vks;
    Ok(hotkey)
}

#[tauri::command]
fn set_wallpaper_graph_enabled(app: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    if !enabled {
        if let Some(win) = app.get_webview_window("wallpaper") {
            let _ = win.close();
        }
        return Ok(false);
    }

    if let Some(existing) = app.get_webview_window("wallpaper") {
        let _ = existing.show();
        return Ok(true);
    }

    let widget_w: f64 = 420.0;
    let widget_h: f64 = 320.0;
    let (pos_x, pos_y) = {
        #[cfg(target_os = "windows")]
        unsafe {
            let sw = GetSystemMetrics(0).max(1280) as f64;
            let sh = GetSystemMetrics(1).max(720) as f64;
            (
                (sw - widget_w - 24.0).max(20.0),
                (sh - widget_h - 68.0).max(40.0),
            )
        }
        #[cfg(not(target_os = "windows"))]
        {
            (980.0, 420.0)
        }
    };

    let _win =
        WebviewWindowBuilder::new(&app, "wallpaper", WebviewUrl::App("wallpaper.html".into()))
            .title("aiku Knowledge Widget")
            .inner_size(widget_w, widget_h)
            .position(pos_x, pos_y)
            .decorations(false)
            .resizable(true)
            .skip_taskbar(true)
            .always_on_top(false)
            .focused(false)
            .shadow(true)
            .build()
            .map_err(|e| format!("Gagal membuat jendela Knowledge Widget: {e}"))?;

    Ok(true)
}

#[tauri::command]
fn get_wallpaper_graph_status(app: tauri::AppHandle) -> bool {
    app.get_webview_window("wallpaper").is_some()
}

#[tauri::command]
fn set_capture_stealth(app: tauri::AppHandle, enabled: bool) -> bool {
    #[cfg(target_os = "windows")]
    {
        let affinity = if enabled {
            WDA_EXCLUDEFROMCAPTURE
        } else {
            WDA_NONE
        };
        for label in ["main", "wallpaper"] {
            if let Some(win) = app.get_webview_window(label) {
                if let Ok(hwnd) = win.hwnd() {
                    unsafe {
                        let _ = SetWindowDisplayAffinity(hwnd.0, affinity);
                    }
                }
            }
        }
        true
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, enabled);
        false
    }
}

#[tauri::command]
async fn pick_screen_region(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
) -> Result<Option<ScreenRegion>, String> {
    if let Some(existing) = app.get_webview_window("region-picker") {
        let _ = existing.close();
    }

    let (tx, rx) = oneshot::channel();
    {
        let mut guard = state
            .region_waiter
            .lock()
            .map_err(|_| "Gagal menyiapkan state pemilih area layar.".to_string())?;
        *guard = Some(tx);
    }

    let (screen_w, screen_h) = if let Some(main_win) = app.get_webview_window("main") {
        if let Ok(Some(mon)) = main_win.current_monitor() {
            let scale = mon.scale_factor();
            (
                (mon.size().width as f64 / scale).max(640.0),
                (mon.size().height as f64 / scale).max(480.0),
            )
        } else {
            (1920.0, 1080.0)
        }
    } else {
        (1920.0, 1080.0)
    };

    let picker = WebviewWindowBuilder::new(
        &app,
        "region-picker",
        WebviewUrl::App("region-picker.html".into()),
    )
    .title("Pilih Area Rekam")
    .inner_size(screen_w, screen_h)
    .position(0.0, 0.0)
    .decorations(false)
    .transparent(true)
    .resizable(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(true)
    .shadow(false)
    .build()
    .map_err(|e| format!("Gagal membuka overlay pemilih area: {e}"))?;

    let app_for_close = app.clone();
    picker.on_window_event(move |ev| {
        if let WindowEvent::Destroyed = ev {
            if let Some(st) = app_for_close.try_state::<AppState>() {
                let maybe_tx = st.region_waiter.lock().ok().and_then(|mut g| g.take());
                if let Some(waiter) = maybe_tx {
                    let _ = waiter.send(None);
                }
            }
        }
    });

    Ok(rx.await.unwrap_or(None))
}

#[tauri::command]
fn complete_screen_region(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    region: Option<ScreenRegion>,
) {
    if let Ok(mut guard) = state.region_waiter.lock() {
        if let Some(tx) = guard.take() {
            let _ = tx.send(region);
        }
    }
    if let Some(win) = app.get_webview_window("region-picker") {
        let _ = win.close();
    }
}

#[tauri::command]
fn read_dropped_files(paths: Vec<String>) -> Result<Vec<DroppedFilePayload>, String> {
    const MAX_FILES: usize = 25;
    const MAX_BYTES_PER_FILE: u64 = 45 * 1024 * 1024;
    let mut results = Vec::new();

    for raw_path in paths.into_iter().take(MAX_FILES) {
        let p = PathBuf::from(&raw_path);
        let meta = match std::fs::metadata(&p) {
            Ok(m) if m.is_file() => m,
            _ => continue,
        };
        if meta.len() > MAX_BYTES_PER_FILE {
            return Err(format!(
                "File {} terlalu besar (maksimal 45 MB untuk Smart Drop).",
                p.file_name().and_then(|n| n.to_str()).unwrap_or("tersebut")
            ));
        }
        let bytes = std::fs::read(&p)
            .map_err(|e| format!("Gagal membaca file yang diseret ({raw_path}): {e}"))?;
        let name = p
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("file")
            .to_string();
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        results.push(DroppedFilePayload {
            name,
            base64: encode_base64_bytes(&bytes),
            size_bytes: meta.len(),
            mime_hint: infer_mime_from_ext(&ext).to_string(),
        });
    }

    Ok(results)
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeNotificationDto {
    id: String,
    app_id: String,
    app_name: String,
    is_whatsapp: bool,
    category: &'static str,
    sender: String,
    body: String,
    arrival_time_ms: i64,
}

impl From<win_notif::RawNativeNotification> for NativeNotificationDto {
    fn from(r: win_notif::RawNativeNotification) -> Self {
        Self {
            id: r.id,
            app_id: r.app_id,
            app_name: r.app_name,
            is_whatsapp: r.is_whatsapp,
            category: r.category,
            sender: r.sender,
            body: r.body,
            arrival_time_ms: r.arrival_time_ms,
        }
    }
}

#[derive(Clone, Debug, Serialize)]
struct NativeNotificationPollResult {
    supported: bool,
    items: Vec<NativeNotificationDto>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct NativeNotificationPushPayload {
    newly_arrived: Vec<NativeNotificationDto>,
    all_items: Vec<NativeNotificationDto>,
}

#[tauri::command]
fn poll_native_notifications(limit: Option<usize>) -> NativeNotificationPollResult {
    let lim = limit.unwrap_or(35).clamp(1, 60);
    match win_notif::poll_wpn_notifications_native(lim) {
        Some(raw_list) => NativeNotificationPollResult {
            supported: true,
            items: raw_list
                .into_iter()
                .map(NativeNotificationDto::from)
                .collect(),
        },
        None => NativeNotificationPollResult {
            supported: false,
            items: Vec::new(),
        },
    }
}

fn percent_encode_component(input: &str) -> String {
    let mut out = String::with_capacity(input.len() * 2);
    for b in input.bytes() {
        if b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_' | b'.' | b'~') {
            out.push(b as char);
        } else {
            out.push('%');
            out.push_str(&format!("{b:02X}"));
        }
    }
    out
}

#[tauri::command]
fn open_whatsapp_reply(text: String, phone: Option<String>) -> Result<bool, String> {
    let clean_text = text.trim();
    if clean_text.is_empty() {
        return Err("Teks balasan tidak boleh kosong.".to_string());
    }
    let query = match phone.as_deref().map(str::trim).filter(|p| !p.is_empty()) {
        Some(ph) => format!(
            "phone={}&text={}",
            percent_encode_component(ph),
            percent_encode_component(clean_text)
        ),
        None => format!("text={}", percent_encode_component(clean_text)),
    };
    let uri = format!("whatsapp://send?{query}");

    #[cfg(target_os = "windows")]
    {
        let mut cmd = Command::new("rundll32.exe");
        cmd.arg("url.dll,FileProtocolHandler")
            .arg(&uri)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .creation_flags(CREATE_NO_WINDOW);
        let _ = cmd
            .spawn()
            .map_err(|e| format!("Gagal membuka WhatsApp Desktop: {e}"))?;
        Ok(true)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = uri;
        Ok(false)
    }
}

#[cfg(target_os = "windows")]
fn spawn_notification_daemon(app_handle: tauri::AppHandle) {
    let _ = std::thread::Builder::new()
        .name("aiku-notif-daemon".into())
        .spawn(move || {
            let mut seen_ids: HashSet<String> = HashSet::with_capacity(128);
            let mut initialized = false;

            loop {
                std::thread::sleep(Duration::from_millis(750));

                let Some(raw_items) = win_notif::poll_wpn_notifications_native(35) else {
                    continue;
                };

                let all_dtos: Vec<NativeNotificationDto> = raw_items
                    .into_iter()
                    .map(NativeNotificationDto::from)
                    .collect();

                if !initialized {
                    for it in &all_dtos {
                        seen_ids.insert(it.id.clone());
                    }
                    initialized = true;
                    let _ = app_handle.emit(
                        "aiku-native-notifications",
                        NativeNotificationPushPayload {
                            newly_arrived: Vec::new(),
                            all_items: all_dtos,
                        },
                    );
                    continue;
                }

                let mut newly_arrived: Vec<NativeNotificationDto> = Vec::new();
                for it in &all_dtos {
                    if seen_ids.insert(it.id.clone()) {
                        newly_arrived.push(it.clone());
                    }
                }

                if !newly_arrived.is_empty() {
                    if seen_ids.len() > 600 {
                        seen_ids.clear();
                        for it in &all_dtos {
                            seen_ids.insert(it.id.clone());
                        }
                    }
                    let _ = app_handle.emit(
                        "aiku-native-notifications",
                        NativeNotificationPushPayload {
                            newly_arrived,
                            all_items: all_dtos,
                        },
                    );
                }
            }
        });
}

#[tauri::command]
fn set_companion_tracking(enabled: bool) -> bool {
    COMPANION_TRACKING.store(enabled, Ordering::Relaxed);
    enabled
}

#[tauri::command]
fn trim_working_set() -> bool {
    #[cfg(target_os = "windows")]
    unsafe {
        let proc = GetCurrentProcess();
        SetProcessWorkingSetSize(proc, usize::MAX, usize::MAX) != 0
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCheckResult {
    available: bool,
    configured: bool,
    current_version: String,
    version: Option<String>,
    notes: Option<String>,
    date: Option<String>,
    message: String,
}

#[tauri::command]
fn get_app_version(app: tauri::AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
async fn check_app_update(app: tauri::AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    let updater = match app.updater() {
        Ok(u) => u,
        Err(err) => {
            return Ok(UpdateCheckResult {
                available: false,
                configured: false,
                current_version,
                version: None,
                notes: None,
                date: None,
                message: format!(
                    "Auto-updater belum ditandatangani pada build lokal ({}).",
                    err
                ),
            });
        }
    };

    match updater.check().await {
        Ok(Some(update)) => Ok(UpdateCheckResult {
            available: true,
            configured: true,
            current_version,
            version: Some(update.version.clone()),
            notes: update.body.clone(),
            date: update.date.map(|d| d.to_string()),
            message: format!("Versi baru v{} tersedia untuk dipasang.", update.version),
        }),
        Ok(None) => Ok(UpdateCheckResult {
            available: false,
            configured: true,
            current_version: current_version.clone(),
            version: None,
            notes: None,
            date: None,
            message: format!("aiku v{} sudah merupakan versi terbaru.", current_version),
        }),
        Err(err) => Err(format!("Gagal memeriksa pembaruan: {}", err)),
    }
}

#[tauri::command]
async fn install_app_update(app: tauri::AppHandle, state: State<'_, AppState>) -> Result<String, String> {
    let updater = app
        .updater()
        .map_err(|e| format!("Auto-updater belum aktif: {}", e))?;
    let update = updater
        .check()
        .await
        .map_err(|e| format!("Gagal mengecek rilis terbaru: {}", e))?
        .ok_or_else(|| "Tidak ada pembaruan baru yang tersedia.".to_string())?;

    let target_ver = update.version.clone();
    update
        .download_and_install(|_chunk_len, _content_len| {}, || {})
        .await
        .map_err(|e| format!("Gagal mengunduh/memasang pembaruan v{}: {}", target_ver, e))?;

    state.bridge.shutdown();
    app.restart();
}

#[tauri::command]
fn quit_app(app: tauri::AppHandle, state: State<'_, AppState>) {
    state.bridge.shutdown();
    app.exit(0);
}

fn main() {
    let hotkey_vks = Arc::new(Mutex::new(load_initial_hotkey_vks()));
    let hotkey_vks_for_thread = Arc::clone(&hotkey_vks);
    let hit_box = Arc::new(Mutex::new(HitBox::default()));
    let hit_box_for_thread = Arc::clone(&hit_box);
    let bridge = Arc::new(NodeRpcBridge::new());
    let bridge_for_setup = Arc::clone(&bridge);
    let bridge_for_exit = Arc::clone(&bridge);

    let app_state = AppState {
        bridge,
        hotkey_vks,
        hit_box,
        region_waiter: Mutex::new(None),
        next_id: AtomicU64::new(1_000_000),
    };

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(app_state)
        .setup(move |app| {
            let mut main_hwnd_raw: usize = 0;
            if let Some(window) = app.get_webview_window("main") {
                center_top_window(&window, CANVAS_WIDTH, CANVAS_HEIGHT);
                let _ = window.set_ignore_cursor_events(true);
                #[cfg(target_os = "windows")]
                if let Ok(hwnd) = window.hwnd() {
                    main_hwnd_raw = hwnd.0 as usize;
                }
                let win_clone = window.clone();
                window.on_window_event(move |event| match event {
                    WindowEvent::Focused(false) => {
                        let _ = win_clone.emit("island-blur", ());
                    }
                    WindowEvent::ScaleFactorChanged { .. } => {
                        center_top_window(&win_clone, CANVAS_WIDTH, CANVAS_HEIGHT);
                    }
                    _ => {}
                });
            }

            // Eager-start Node.js sidecar secara paralel selagi WebView2 melakukan inisialisasi
            let app_handle_for_worker = app.handle().clone();
            std::thread::spawn(move || {
                let _ = bridge_for_setup.ensure_started(&app_handle_for_worker);
            });

            #[cfg(target_os = "windows")]
            spawn_island_daemon(
                app.handle().clone(),
                main_hwnd_raw,
                hotkey_vks_for_thread,
                hit_box_for_thread,
            );

            #[cfg(target_os = "windows")]
            spawn_notification_daemon(app.handle().clone());

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            rpc_call,
            hide_island,
            resize_island,
            update_hit_box,
            set_global_hotkey,
            set_wallpaper_graph_enabled,
            get_wallpaper_graph_status,
            set_capture_stealth,
            pick_screen_region,
            complete_screen_region,
            read_dropped_files,
            poll_native_notifications,
            open_whatsapp_reply,
            trim_working_set,
            set_companion_tracking,
            get_app_version,
            check_app_update,
            install_app_update,
            quit_app
        ])
        .build(tauri::generate_context!())
        .expect("Gagal membangun aplikasi desktop aiKu");

    app.run(move |_app_handle, event| {
        if let RunEvent::Exit = event {
            bridge_for_exit.shutdown();
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_hotkey_combinations_uniquely_up_to_three_keys() {
        assert_eq!(parse_hotkey_to_vks("Alt+Space"), vec![0x12, 0x20]);
        assert_eq!(
            parse_hotkey_to_vks("Ctrl+Shift+A+B"),
            vec![0x11, 0x10, b'A' as i32]
        );
        assert_eq!(parse_hotkey_to_vks("Alt+Alt+F9"), vec![0x12, 0x78]);
    }

    #[test]
    fn default_hitbox_centers_idle_pill() {
        let hb = HitBox::default();
        assert_eq!(hb.right - hb.left, 310.0);
        assert_eq!(hb.bottom, 40.0);
        assert!(!hb.dragging);
    }
}
