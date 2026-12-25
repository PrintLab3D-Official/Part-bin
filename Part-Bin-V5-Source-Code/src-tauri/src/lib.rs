// Windows flag so spawned processes never pop up a console window.
#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Fully stop the local Ollama so nothing runs in the background.
#[tauri::command]
fn stop_ollama() -> Result<String, String> {
  use std::process::Command;
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    // Kill the tray app and the server process (ignore "not found").
    let _ = Command::new("taskkill").args(["/F", "/IM", "ollama app.exe"]).creation_flags(CREATE_NO_WINDOW).output();
    let _ = Command::new("taskkill").args(["/F", "/IM", "ollama.exe"]).creation_flags(CREATE_NO_WINDOW).output();
    Ok("stopped".into())
  }
  #[cfg(not(target_os = "windows"))]
  {
    let _ = Command::new("pkill").args(["-f", "ollama"]).output();
    Ok("stopped".into())
  }
}

/// Start the local Ollama server (headless) so the API actually comes online.
#[tauri::command]
fn start_ollama() -> Result<String, String> {
  use std::process::Command;
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    // DETACHED_PROCESS + CREATE_NO_WINDOW: no console, survives app close.
    const DETACHED_PROCESS: u32 = 0x0000_0008;
    let flags = CREATE_NO_WINDOW | DETACHED_PROCESS;
    let mut last = String::new();
    // Prefer running the server binary directly at its install path.
    if let Some(local) = std::env::var_os("LOCALAPPDATA") {
      let srv = std::path::Path::new(&local).join("Programs").join("Ollama").join("ollama.exe");
      if srv.exists() {
        match Command::new(&srv).arg("serve").creation_flags(flags).spawn() {
          Ok(_) => return Ok("started".into()),
          Err(e) => last = e.to_string(),
        }
      }
    }
    // Fallback: rely on PATH.
    match Command::new("ollama").arg("serve").creation_flags(flags).spawn() {
      Ok(_) => Ok("started".into()),
      Err(e) => Err(format!("Could not start Ollama ({}). Is it installed?", if last.is_empty() { e.to_string() } else { last })),
    }
  }
  #[cfg(not(target_os = "windows"))]
  {
    Command::new("ollama").arg("serve").spawn().map_err(|e| e.to_string())?;
    Ok("started".into())
  }
}

/// Read a text file the user explicitly picked in the native dialog.
/// Done in Rust so we don't need the fs plugin's path-scope config.
#[tauri::command]
fn read_text_file_abs(path: String) -> Result<String, String> {
  std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

/// Read the first sheet of a spreadsheet (.xlsx/.xls/.ods) as rows of strings,
/// so EasyEDA-style BOMs import without a "Save As CSV" step.
#[tauri::command]
fn read_spreadsheet(path: String) -> Result<Vec<Vec<String>>, String> {
  use calamine::{open_workbook_auto, Reader};
  let mut wb = open_workbook_auto(&path).map_err(|e| e.to_string())?;
  let name = wb.sheet_names().first().cloned().ok_or_else(|| "The file has no sheets".to_string())?;
  let range = wb.worksheet_range(&name).map_err(|e| e.to_string())?;
  Ok(sheet_rows(&range))
}

/// V5: the same, from the file's bytes. BOM import now uses the ordinary file
/// picker (the dialog plugin was removed, see run()), which gives the page the
/// file's contents rather than a path.
#[tauri::command]
fn read_spreadsheet_bytes(data: Vec<u8>) -> Result<Vec<Vec<String>>, String> {
  use calamine::{open_workbook_auto_from_rs, Reader};
  let mut wb = open_workbook_auto_from_rs(std::io::Cursor::new(data)).map_err(|e| e.to_string())?;
  let name = wb.sheet_names().first().cloned().ok_or_else(|| "The file has no sheets".to_string())?;
  let range = wb.worksheet_range(&name).map_err(|e| e.to_string())?;
  Ok(sheet_rows(&range))
}

fn sheet_rows(range: &calamine::Range<calamine::Data>) -> Vec<Vec<String>> {
  use calamine::DataType;
  let mut out: Vec<Vec<String>> = Vec::new();
  for row in range.rows() {
    let cells: Vec<String> = row.iter().map(|c| {
      if c.is_empty() { String::new() }
      else if let Some(s) = c.get_string() { s.to_string() }
      else if let Some(f) = c.get_float() { if f.fract() == 0.0 { (f as i64).to_string() } else { f.to_string() } }
      else if let Some(i) = c.get_int() { i.to_string() }
      else if let Some(b) = c.get_bool() { b.to_string() }
      else { c.to_string() }
    }).collect();
    out.push(cells);
  }
  out
}

/// The user's Downloads folder, so the file dialog can open there by default.
#[tauri::command]
fn downloads_dir() -> Option<String> {
  #[cfg(target_os = "windows")]
  let base = std::env::var_os("USERPROFILE");
  #[cfg(not(target_os = "windows"))]
  let base = std::env::var_os("HOME");
  base.map(|h| std::path::Path::new(&h).join("Downloads").to_string_lossy().to_string())
}

/// Write label HTML to a temp file and open it in the default browser so it can
/// be printed. Needed on macOS, where the WKWebView engine ignores the
/// JavaScript `window.print()` that works fine on Windows' WebView2.
#[tauri::command]
fn print_html(html: String) -> Result<String, String> {
  let mut path = std::env::temp_dir();
  path.push("parts-bin-labels.html");
  std::fs::write(&path, html).map_err(|e| e.to_string())?;
  let p = path.to_string_lossy().to_string();
  #[cfg(target_os = "macos")]
  {
    std::process::Command::new("open").arg(&p).spawn().map_err(|e| e.to_string())?;
  }
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let _ = std::process::Command::new("cmd").args(["/C", "start", "", &p]).creation_flags(CREATE_NO_WINDOW).spawn();
  }
  #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
  {
    let _ = std::process::Command::new("xdg-open").arg(&p).spawn();
  }
  Ok(p)
}


/// ---------------------------------------------------------------------
/// PIN reset: prove the person at the keyboard is the signed-in Windows user.
/// Windows Hello does it (the "Verify it's you" dialog: PIN, face, fingerprint). The app never
/// sees a password and nothing is stored or logged.
/// On other platforms these report "unavailable" and the lock screen hides the button.
/// ---------------------------------------------------------------------

/// Is Windows Hello set up on this PC?
/// NOTE: all three are `async` on purpose. Tauri runs plain commands on the main (UI) thread,
/// and these block while Windows shows a dialog that needs that thread alive. Blocking it
/// deadlocks the app (Windows reports "stopped responding" and closes it).
#[tauri::command]
async fn pin_hello_available() -> bool {
  #[cfg(target_os = "windows")]
  {
    use windows::Security::Credentials::UI::{UserConsentVerifier, UserConsentVerifierAvailability};
    let r = tauri::async_runtime::spawn_blocking(|| -> bool {
      unsafe { let _ = windows::Win32::System::WinRT::RoInitialize(windows::Win32::System::WinRT::RO_INIT_MULTITHREADED); }
      UserConsentVerifier::CheckAvailabilityAsync()
        .and_then(|op| op.get())
        .map(|a| a == UserConsentVerifierAvailability::Available)
        .unwrap_or(false)
    }).await.unwrap_or(false);
    return r;
  }
  #[allow(unreachable_code)]
  false
}

/// Show the Windows Hello dialog. Returns "verified", "cancelled", "unavailable" or "failed".
#[tauri::command]
async fn pin_verify_hello(window: tauri::WebviewWindow) -> Result<String, String> {
  #[cfg(target_os = "windows")]
  {
    use windows::core::HSTRING;
    use windows_future::IAsyncOperation;
    use windows::Security::Credentials::UI::{UserConsentVerifier, UserConsentVerificationResult};
    use windows::Win32::Foundation::HWND;
    use windows::Win32::System::WinRT::{IUserConsentVerifierInterop, RoInitialize, RO_INIT_MULTITHREADED};
    // HWND as a plain integer so it can cross into the worker thread.
    let hwnd: isize = window.hwnd().map(|h| h.0 as isize).map_err(|e| e.to_string())?;
    let r = tauri::async_runtime::spawn_blocking(move || -> String {
      unsafe { let _ = RoInitialize(RO_INIT_MULTITHREADED); }
      let interop: IUserConsentVerifierInterop = match windows::core::factory::<UserConsentVerifier, IUserConsentVerifierInterop>() {
        Ok(f) => f, Err(_) => return "unavailable".into(),
      };
      let msg = HSTRING::from("Parts Bin: confirm it's you to remove the PIN lock");
      let op: IAsyncOperation<UserConsentVerificationResult> = match unsafe { interop.RequestVerificationForWindowAsync(HWND(hwnd as *mut _), &msg) } {
        Ok(o) => o, Err(_) => return "unavailable".into(),
      };
      match op.get() {
        Ok(UserConsentVerificationResult::Verified) => "verified".into(),
        Ok(UserConsentVerificationResult::Canceled) => "cancelled".into(),
        Ok(UserConsentVerificationResult::DeviceNotPresent)
        | Ok(UserConsentVerificationResult::NotConfiguredForUser)
        | Ok(UserConsentVerificationResult::DisabledByPolicy) => "unavailable".into(),
        Ok(_) => "failed".into(),
        Err(_) => "unavailable".into(),
      }
    }).await.unwrap_or_else(|_| "failed".into());
    return Ok(r);
  }
  #[allow(unreachable_code)]
  Ok("unavailable".into())
}

/// ---------------------------------------------------------------------
/// Startup safety net (the "black screen on launch" fix).
/// The window is created hidden (tauri.conf.json `visible: false`) so the user
/// never sees an unpainted black/white frame while WebView2 is still starting.
/// The frontend calls `app_ready` right after its first render and only then is
/// the window shown. If that call never comes (webview stalled, script error
/// before the boot line), a fallback thread shows the window anyway after a few
/// seconds and, once, reloads the webview so a one-off stall recovers itself.
/// ---------------------------------------------------------------------
static APP_READY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);

fn show_main(app: &tauri::AppHandle) {
  use tauri::Manager;
  if let Some(w) = app.get_webview_window("main") {
    let _ = w.show();
    let _ = w.set_focus();
  }
}

/// The frontend has painted its first frame: show the window.
#[tauri::command]
fn app_ready(app: tauri::AppHandle) {
  APP_READY.store(true, std::sync::atomic::Ordering::SeqCst);
  show_main(&app);
}

/// Open the folder that holds the app's data (WebView2 storage) in the file manager.
/// Used by the recovery screen so a stuck user can still reach their data.
#[tauri::command]
fn open_data_dir(app: tauri::AppHandle) -> Result<String, String> {
  use tauri::Manager;
  let dir = app.path().app_local_data_dir().map_err(|e| e.to_string())?;
  let p = dir.to_string_lossy().to_string();
  #[cfg(target_os = "windows")]
  {
    use std::os::windows::process::CommandExt;
    let _ = std::process::Command::new("explorer").arg(&p).creation_flags(CREATE_NO_WINDOW).spawn();
  }
  #[cfg(target_os = "macos")]
  { let _ = std::process::Command::new("open").arg(&p).spawn(); }
  #[cfg(all(not(target_os = "macos"), not(target_os = "windows")))]
  { let _ = std::process::Command::new("xdg-open").arg(&p).spawn(); }
  Ok(p)
}

/// ---------------------------------------------------------------------
/// V5 backups: write a full-data backup into Documents/Parts Bin backups
/// without a dialog (before an update, before a data migration). The label
/// is reduced to safe filename characters; the path is chosen here, never by
/// the page. Returns the full path so the app can tell the user where it is.
/// ---------------------------------------------------------------------
fn stamp_utc() -> String {
  let secs = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0) as i64;
  let (days, rem) = (secs.div_euclid(86_400), secs.rem_euclid(86_400));
  // civil-from-days (Howard Hinnant), no date crate needed
  let z = days + 719_468;
  let era = z.div_euclid(146_097);
  let doe = z - era * 146_097;
  let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  let mp = (5 * doy + 2) / 153;
  let d = doy - (153 * mp + 2) / 5 + 1;
  let m = if mp < 10 { mp + 3 } else { mp - 9 };
  let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
  format!("{:04}-{:02}-{:02}-{:02}{:02}{:02}", y, m, d, rem / 3600, (rem % 3600) / 60, rem % 60)
}

#[tauri::command]
fn write_backup(app: tauri::AppHandle, json: String, label: String, stamp: Option<String>) -> Result<String, String> {
  use tauri::Manager;
  let base = app.path().document_dir().or_else(|_| app.path().home_dir()).map_err(|e| e.to_string())?;
  let dir = base.join("Parts Bin backups");
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let safe: String = label.chars().map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '.' || c == '_' { c } else { '-' }).take(60).collect();
  /* the page sends its own local date and time ("2026-12-19-171500"), so a file made in the evening is not named for the next day (UTC); without it the UTC stamp is used as before */
  let st: String = stamp.map(|s| s.chars().filter(|c| c.is_ascii_digit() || *c == '-').take(24).collect::<String>()).filter(|s| !s.is_empty()).unwrap_or_else(stamp_utc);
  let mut path = dir.join(format!("parts-bin-{}-{}.json", safe, st));
  let mut n = 2;
  while path.exists() { path = dir.join(format!("parts-bin-{}-{}-{}.json", safe, st, n)); n += 1; }
  let tmp = path.with_extension("json.tmp");
  std::fs::write(&tmp, json.as_bytes()).map_err(|e| e.to_string())?;
  std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
  Ok(path.to_string_lossy().to_string())
}

/// ---------------------------------------------------------------------
/// V5 Claude connector bridge. Everything lives in <app data>/claude/:
///   inventory.json   the allow-listed export the connector reads
///   alive.json       heartbeat, so the connector knows the app is open
///   inbox/*.json     change requests written by the connector
///   results/*.json   the app's answer to each request
/// The page never chooses a path: names are checked against that fixed list.
/// Only the app's own code applies changes (see web/js/30-claude.js).
/// ---------------------------------------------------------------------
fn claude_dir(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
  use tauri::Manager;
  app.path().app_local_data_dir().map(|d| d.join("claude")).map_err(|e| e.to_string())
}
fn claude_rel(name: &str) -> Option<std::path::PathBuf> {
  if name == "inventory.json" || name == "alive.json" { return Some(name.into()); }
  let id = name.strip_prefix("results/")?.strip_suffix(".json")?;
  if id.is_empty() || id.len() > 64 || !id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_') { return None; }
  Some(std::path::Path::new("results").join(format!("{}.json", id)))
}
#[tauri::command]
fn claude_write(app: tauri::AppHandle, name: String, json: String) -> Result<(), String> {
  let rel = claude_rel(&name).ok_or_else(|| "not an allowed file name".to_string())?;
  let path = claude_dir(&app)?.join(rel);
  if let Some(p) = path.parent() { std::fs::create_dir_all(p).map_err(|e| e.to_string())?; }
  std::fs::create_dir_all(claude_dir(&app)?.join("inbox")).map_err(|e| e.to_string())?;
  let tmp = path.with_extension("json.tmp");
  std::fs::write(&tmp, json.as_bytes()).map_err(|e| e.to_string())?;
  std::fs::rename(&tmp, &path).map_err(|e| e.to_string())
}
/// Read and remove up to 50 waiting requests (oldest name first, each at most 256 KB).
#[tauri::command]
fn claude_inbox_take(app: tauri::AppHandle) -> Result<Vec<String>, String> {
  let dir = claude_dir(&app)?.join("inbox");
  if !dir.exists() { return Ok(vec![]); }
  let mut names: Vec<std::path::PathBuf> = std::fs::read_dir(&dir).map_err(|e| e.to_string())?
    .filter_map(|e| e.ok().map(|e| e.path()))
    .filter(|p| p.extension().map(|x| x == "json").unwrap_or(false))
    .collect();
  names.sort();
  let mut out = Vec::new();
  for p in names.into_iter().take(50) {
    let too_big = std::fs::metadata(&p).map(|m| m.len() > 256 * 1024).unwrap_or(true);
    if !too_big { if let Ok(s) = std::fs::read_to_string(&p) { out.push(s); } }
    let _ = std::fs::remove_file(&p);
  }
  Ok(out)
}
/// The setting was turned off: remove the whole folder (export, inbox, results).
#[tauri::command]
fn claude_disable(app: tauri::AppHandle) -> Result<(), String> {
  let dir = claude_dir(&app)?;
  if dir.exists() { std::fs::remove_dir_all(&dir).map_err(|e| e.to_string())?; }
  Ok(())
}
/// Self-updating connector (V5.1): the connector's tool code is built into app.exe
/// from connector/server (+ the shared matcher) and delivered to claude/connector/,
/// where the installed connector's loader picks it up (see connector/server/index.js).
/// Fixed file list; the page never chooses a path or file content.
const CONNECTOR_FILES: [(&str, &str); 3] = [
  ("core.js", include_str!("../../connector/server/core.js")),
  ("views.js", include_str!("../../connector/server/views.js")),
  ("shared/match.cjs", concat!("/* GENERATED from web/js/29-match.js by scripts/sync-shared.mjs — do not edit here. */\n", include_str!("../../web/js/29-match.js"))),
];
/// The embedded files, so the page can hash them for version.json.
#[tauri::command]
fn claude_connector_source() -> std::collections::HashMap<String, String> {
  CONNECTOR_FILES.iter().map(|(n, s)| (n.to_string(), s.to_string())).collect()
}
/// Write the embedded files (only those that changed), then version.json last.
/// Returns true if anything was written.
#[tauri::command]
fn claude_install_connector(app: tauri::AppHandle, version_json: String) -> Result<bool, String> {
  if version_json.len() > 4096 || serde_json::from_str::<serde_json::Value>(&version_json).is_err() { return Err("bad version.json".into()); }
  let dir = claude_dir(&app)?.join("connector");
  let mut changed = false;
  for (name, text) in CONNECTOR_FILES.iter() {
    let path = dir.join(name);
    if std::fs::read_to_string(&path).map(|s| s == *text).unwrap_or(false) { continue; }
    if let Some(p) = path.parent() { std::fs::create_dir_all(p).map_err(|e| e.to_string())?; }
    let tmp = path.with_extension("tmp");
    std::fs::write(&tmp, text.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    changed = true;
  }
  let vpath = dir.join("version.json");
  if changed || std::fs::read_to_string(&vpath).map(|s| s != version_json).unwrap_or(true) {
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let tmp = dir.join("version.json.tmp");
    std::fs::write(&tmp, version_json.as_bytes()).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, &vpath).map_err(|e| e.to_string())?;
    changed = true;
  }
  Ok(changed)
}
#[tauri::command]
fn claude_path(app: tauri::AppHandle) -> Result<String, String> {
  Ok(claude_dir(&app)?.to_string_lossy().to_string())
}

/// How this install can update itself: "auto" (Windows installer, macOS, Linux AppImage —
/// the Tauri updater replaces the app) or "manual" (Linux .deb/.rpm, where the package
/// manager owns the files: the update popup opens the release page instead).
#[tauri::command]
fn update_kind() -> String {
  #[cfg(target_os = "linux")]
  { if std::env::var_os("APPIMAGE").is_some() { return "auto".into(); } return "manual".into(); }
  #[allow(unreachable_code)]
  "auto".into()
}

/// One Parts Bin at a time (5.0.2). Two copies each keep their own copy of the data in memory, so the one that saves
/// last overwrites the other's changes; and they share one WebView2 browser process, so if the copy that started it
/// is ended abruptly, the other copy's window is destroyed and it lingered with no window. A named mutex per app ID:
/// a second start waits up to 5 s (an update's close-and-reopen), then brings the open window to the front and quits.
#[cfg(target_os = "windows")]
fn single_instance(identifier: &str, title: &str) -> bool {
  use windows::core::PCWSTR;
  use windows::Win32::Foundation::{WAIT_ABANDONED, WAIT_OBJECT_0};
  use windows::Win32::System::Threading::{CreateMutexW, WaitForSingleObject};
  use windows::Win32::UI::WindowsAndMessaging::{FindWindowW, IsIconic, SetForegroundWindow, ShowWindow, SW_RESTORE};
  let wide = |s: &str| s.encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
  let name = wide(&format!("Local\\{}.single-instance", identifier));
  let Ok(h) = (unsafe { CreateMutexW(None, false, PCWSTR(name.as_ptr())) }) else { return true; };
  for wait_ms in [0u32, 5000] {
    let r = unsafe { WaitForSingleObject(h, wait_ms) };
    if r == WAIT_OBJECT_0 || r == WAIT_ABANDONED { return true; }   // the handle is never closed: ours until this process ends
  }
  let t = wide(title);
  if let Ok(w) = unsafe { FindWindowW(PCWSTR::null(), PCWSTR(t.as_ptr())) } {
    unsafe { if IsIconic(w).as_bool() { let _ = ShowWindow(w, SW_RESTORE); } let _ = SetForegroundWindow(w); }
  }
  false
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  let context = tauri::generate_context!();
  #[cfg(target_os = "windows")]
  {
    let title = context.config().app.windows.first().map(|w| w.title.clone()).unwrap_or_else(|| "Parts Bin".into());
    if !single_instance(&context.config().identifier, &title) { return; }
  }
  tauri::Builder::default()
    .plugin(tauri_plugin_http::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init())
    /* No tauri_plugin_dialog (removed in V5): its start-up script replaced
       window.confirm with an async version, so every "Are you sure?" in the
       app went ahead without asking (and threw "not allowed by ACL"). */
    .plugin(tauri_plugin_notification::init())
    .invoke_handler(tauri::generate_handler![stop_ollama, start_ollama, read_text_file_abs, downloads_dir, read_spreadsheet, read_spreadsheet_bytes, print_html, pin_hello_available, pin_verify_hello, app_ready, open_data_dir, write_backup, update_kind, claude_write, claude_inbox_take, claude_disable, claude_path, claude_connector_source, claude_install_connector])
    .setup(|app| {
      if cfg!(debug_assertions) {
        app.handle().plugin(
          tauri_plugin_log::Builder::default()
            .level(log::LevelFilter::Info)
            .build(),
        )?;
      }
      // Startup fallback: never leave the window hidden, never leave a stalled webview alone.
      let h = app.handle().clone();
      std::thread::spawn(move || {
        use std::sync::atomic::Ordering;
        use tauri::Manager;
        std::thread::sleep(std::time::Duration::from_millis(4000));
        if !APP_READY.load(Ordering::SeqCst) { show_main(&h); }
        std::thread::sleep(std::time::Duration::from_millis(8000));
        if !APP_READY.load(Ordering::SeqCst) {
          // 12 s with no first paint: reload the page once. A stalled WebView2
          // usually comes good on a second navigation; a real script error just
          // lands on the in-page recovery screen again, so this cannot loop.
          if let Some(w) = h.get_webview_window("main") { let _ = w.eval("location.reload()"); }
        }
      });
      Ok(())
    })
    .build(context)
    .expect("error while running tauri application")
    .run(|app, event| {
      /* No window left (closed, or destroyed because WebView2 went away) = quit. Before 5.0.2 a copy whose window was
         destroyed that way stayed running with no window, and the next start opened a second copy. */
      if let tauri::RunEvent::WindowEvent { event: tauri::WindowEvent::Destroyed, label, .. } = &event {
        use tauri::Manager;
        if app.webview_windows().keys().all(|l| l == label) { app.exit(0); }
      }
    });
}
