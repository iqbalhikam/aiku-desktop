/* ============================================================================
   aiku — Tauri v2 Auto-Updater UI Controller (ES Module)
   Checks GitHub Releases latest.json via Tauri updater plugin and allows
   1-click download, verify, install & restart directly from Settings -> About.
   ============================================================================ */

export function initUpdaterUi({ bridge }) {
  const versionEl = document.getElementById("sw-about-version");
  const statusEl = document.getElementById("sw-updater-status");
  const checkBtn = document.getElementById("sw-btn-check-update");
  const installBtn = document.getElementById("sw-btn-install-update");

  if (!checkBtn) return null;

  const tauriInvoke = () => window.__TAURI__?.core?.invoke;

  async function refreshVersion() {
    const invoke = tauriInvoke();
    if (typeof invoke !== "function") return;
    try {
      const ver = await invoke("get_app_version");
      if (versionEl && ver) {
        versionEl.textContent = `Versi ${ver} · Windows 11 Top-Edge Dynamic Island`;
      }
    } catch {}
  }

  async function checkForUpdates(silent = false) {
    const invoke = tauriInvoke();
    if (typeof invoke !== "function") {
      if (!silent) {
        if (statusEl) statusEl.textContent = "Auto-updater hanya aktif di aplikasi desktop Tauri (.exe / installer).";
        bridge.showToast("Auto-updater aktif di mode Desktop Tauri.", "info");
      }
      return;
    }

    checkBtn.disabled = true;
    if (statusEl) statusEl.textContent = "Memeriksa pembaruan terbaru…";
    try {
      const res = await invoke("check_app_update");
      if (versionEl && res?.currentVersion) {
        versionEl.textContent = `Versi ${res.currentVersion} · Windows 11 Top-Edge Dynamic Island`;
      }
      if (statusEl && res?.message) {
        statusEl.textContent = res.message;
      }
      if (installBtn) {
        installBtn.classList.toggle("hidden", !res?.available);
      }
      if (res?.available && !silent) {
        bridge.showToast(`Pembaruan v${res.version} siap dipasang!`, "ok");
      } else if (!silent && res?.message) {
        bridge.showToast(res.message, res.configured ? "ok" : "info");
      }
    } catch (err) {
      const msg = err?.message || String(err);
      if (statusEl) statusEl.textContent = msg;
      if (!silent) bridge.showToast(msg, "error");
    } finally {
      checkBtn.disabled = false;
    }
  }

  async function installUpdate() {
    const invoke = tauriInvoke();
    if (typeof invoke !== "function") return;
    if (installBtn) installBtn.disabled = true;
    checkBtn.disabled = true;
    if (statusEl) statusEl.textContent = "Mengunduh & memasang pembaruan… aplikasi akan restart otomatis.";
    try {
      await invoke("install_app_update");
    } catch (err) {
      const msg = err?.message || String(err);
      if (statusEl) statusEl.textContent = msg;
      bridge.showToast(msg, "error");
      if (installBtn) installBtn.disabled = false;
      checkBtn.disabled = false;
    }
  }

  checkBtn.addEventListener("click", () => void checkForUpdates(false));
  installBtn?.addEventListener("click", () => void installUpdate());

  void refreshVersion();
  return { checkForUpdates, installUpdate };
}
