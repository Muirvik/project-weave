//! Starts the desktop app when the user signs in, off by default.

#[cfg(target_os = "linux")]
use std::path::PathBuf;

#[cfg(target_os = "linux")]
use crate::config;

fn exe_string() -> Result<String, String> {
    std::env::current_exe()
        .map(|p| p.display().to_string())
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "linux")]
fn desktop_file() -> PathBuf {
    config::config_dir()
        .parent()
        .map(|p| p.join("autostart"))
        .unwrap_or_else(|| PathBuf::from("."))
        .join("taltho-desktop.desktop")
}

#[cfg(target_os = "linux")]
pub fn set(enabled: bool) -> Result<(), String> {
    let path = desktop_file();
    if !enabled {
        return match std::fs::remove_file(&path) {
            Ok(()) => Ok(()),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
            Err(e) => Err(format!("{}: {e}", path.display())),
        };
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| format!("{}: {e}", dir.display()))?;
    }
    let exe = exe_string()?;
    let escaped = exe.replace('\\', "\\\\").replace('"', "\\\"");
    let text = format!(
        "[Desktop Entry]\nType=Application\nName=Taltho\nComment=Taltho desktop app\nExec=\"{escaped}\" --minimized\nX-GNOME-Autostart-enabled=true\nTerminal=false\n"
    );
    std::fs::write(&path, text).map_err(|e| format!("{}: {e}", path.display()))
}

/// Removes the entry of an earlier name of this app; true when there was one.
#[cfg(target_os = "linux")]
pub fn remove_named(_title: &str, program: &str) -> bool {
    std::fs::remove_file(desktop_file().with_file_name(format!("{program}.desktop"))).is_ok()
}

#[cfg(target_os = "linux")]
pub fn is_enabled() -> bool {
    desktop_file().exists()
}

#[cfg(target_os = "windows")]
fn reg(args: &[&str]) -> Result<std::process::Output, String> {
    use std::os::windows::process::CommandExt;
    std::process::Command::new("reg")
        .args(args)
        .creation_flags(0x0800_0000)
        .output()
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "windows")]
pub fn set(enabled: bool) -> Result<(), String> {
    let key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    if enabled {
        let exe = exe_string()?;
        let value = format!("\"{exe}\" --minimized");
        let out = reg(&[
            "add", key, "/v", "Taltho", "/t", "REG_SZ", "/d", &value, "/f",
        ])?;
        if out.status.success() {
            return Ok(());
        }
        return Err(String::from_utf8_lossy(&out.stderr).trim().to_string());
    }
    let query = reg(&["query", key, "/v", "Taltho"])?;
    if !query.status.success() {
        return Ok(());
    }
    let out = reg(&["delete", key, "/v", "Taltho", "/f"])?;
    if out.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&out.stderr).trim().to_string())
    }
}

/// Removes the entry of an earlier name of this app; true when there was one.
#[cfg(target_os = "windows")]
pub fn remove_named(title: &str, _program: &str) -> bool {
    let key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    reg(&["delete", key, "/v", title, "/f"]).is_ok_and(|o| o.status.success())
}

#[cfg(target_os = "windows")]
pub fn is_enabled() -> bool {
    let key = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
    reg(&["query", key, "/v", "Taltho"]).is_ok_and(|o| o.status.success())
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
pub fn set(_enabled: bool) -> Result<(), String> {
    Err("Start with the computer is supported on Linux and Windows.".into())
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
pub fn remove_named(_title: &str, _program: &str) -> bool {
    false
}

#[cfg(not(any(target_os = "linux", target_os = "windows")))]
pub fn is_enabled() -> bool {
    false
}
