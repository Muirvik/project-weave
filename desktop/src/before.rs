//! Taltho had other names until version 0.3.0. This is the only place in the desktop app
//! that still knows them: the first start moves the settings and data to the new names.

use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::Duration;

use crate::autostart;
use crate::config::{self, t, toml_string};

/// Newest first: for programs and folders, and as people saw it.
const NAMES: [(&str, &str); 2] = [("kobot", "Kobot"), ("weave", "Weave")];

/// Moves everything of an old name that has no new version yet. Doing it twice is harmless.
pub fn move_in() -> Result<(), String> {
    for (name, title) in NAMES {
        move_from(name, title)?;
    }
    Ok(())
}

fn move_from(name: &str, title: &str) -> Result<(), String> {
    let data = config::data_dir();
    let old_data = data.with_file_name(if cfg!(windows) { title } else { name });
    let settings = config::config_dir();
    let old_settings = settings.with_file_name(format!("{name}-desktop"));
    // The settings go last: once they have moved, the app starts with them.
    let mut pairs = vec![(old_data.clone(), data.clone())];
    // What the window itself keeps, such as the sign-in.
    let identifier = |name: &str| format!("io.{name}.desktop");
    if let Some(dir) = data.parent() {
        pairs.push((dir.join(identifier(name)), dir.join(identifier("taltho"))));
    }
    pairs.push((old_settings, settings));
    if pairs.iter().all(|(old, new)| !old.exists() || new.exists()) {
        return Ok(());
    }
    stop_old_app(name);
    wait_until_free(&old_data)?;
    if !data.exists() {
        adopt_config(name, title, &old_data, &data)?;
    }
    for (old, new) in &pairs {
        move_folder(old, new)?;
    }
    if autostart::remove_named(title, &format!("{name}-desktop")) {
        // Starting by itself is a comfort: Taltho also works when this fails.
        let _ = autostart::set(true);
    }
    Ok(())
}

fn move_folder(old: &Path, new: &Path) -> Result<(), String> {
    if !old.exists() || new.exists() {
        return Ok(());
    }
    let mut done = std::fs::rename(old, new);
    // On Windows a window that just closed keeps its files for a moment.
    let mut tries = if cfg!(windows) { 50 } else { 0 };
    while done.is_err() && tries > 0 {
        std::thread::sleep(Duration::from_millis(200));
        done = std::fs::rename(old, new);
        tries -= 1;
    }
    done.map_err(|e| {
        format!(
            "{} {} -> {}: {e}",
            t(
                "Je gegevens konden niet mee naar de nieuwe naam. Er is niets gewist.",
                "Your data could not move to the new name. Nothing was erased."
            ),
            old.display(),
            new.display()
        )
    })
}

/// The settings of the local server name its folders in full, so they are made right for
/// the new place just before the folder moves there.
fn adopt_config(name: &str, title: &str, old_data: &Path, data: &Path) -> Result<(), String> {
    let old = old_data.join(format!("{name}.toml"));
    let new = old_data.join("taltho.toml");
    if !old.exists() || new.exists() {
        return Ok(());
    }
    let say = |e: std::io::Error| format!("{}: {e}", old.display());
    let text = std::fs::read_to_string(&old).map_err(say)?;
    std::fs::write(&old, config_text(title, &text, old_data, data)).map_err(say)?;
    std::fs::rename(&old, &new).map_err(say)
}

fn config_text(title: &str, text: &str, old_data: &Path, data: &Path) -> String {
    // Without its closing quote, so that folders inside it match too.
    let quoted = |path: &Path| {
        let mut text = toml_string(&path.display().to_string());
        text.pop();
        text
    };
    let (from, to) = (quoted(old_data), quoted(data));
    text.lines()
        .map(|line| {
            let line = if line.starts_with('#') {
                line.replace(title, "Taltho")
            } else {
                // Only the folder itself or something in it, not a neighbour like "weave-2".
                ["\"", "/", "\\"]
                    .iter()
                    .fold(line.to_string(), |line, end| {
                        line.replace(&format!("{from}{end}"), &format!("{to}{end}"))
                    })
            };
            line + "\n"
        })
        .collect()
}

/// The new program took the place of the old one, which can still be open.
fn stop_old_app(name: &str) {
    let program = format!("{name}-desktop");
    let mut stop = if cfg!(windows) {
        let mut c = Command::new("taskkill");
        c.args(["/T", "/F", "/IM", &format!("{program}.exe")]);
        c
    } else {
        let user = std::env::var("USER").unwrap_or_default();
        let mut c = Command::new("pkill");
        if !user.is_empty() {
            c.args(["-u", &user]);
        }
        c.args(["-x", &program]);
        c
    };
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        stop.creation_flags(0x0800_0000);
    }
    let _ = stop
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
}

/// The server holds this lock while it runs. Its data never moves under a running server.
fn wait_until_free(data: &Path) -> Result<(), String> {
    let path: PathBuf = data.join("serve.lock");
    for _ in 0..100 {
        let Ok(file) = std::fs::File::open(&path) else {
            return Ok(());
        };
        if file.try_lock().is_ok() {
            return Ok(());
        }
        std::thread::sleep(Duration::from_millis(100));
    }
    Err(t(
        "De vorige versie van deze app draait nog. Sluit hem af en open Taltho opnieuw.",
        "The previous version of this app is still running. Close it and open Taltho again.",
    )
    .into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn folders_move_once_and_never_over_something_new() {
        let dir = std::env::temp_dir().join(format!("taltho-move-{}", std::process::id()));
        let (old, new) = (dir.join("weave"), dir.join("taltho"));
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(
            old.join("weave.toml"),
            format!("data = {}\n", toml_string(&old.display().to_string())),
        )
        .unwrap();
        adopt_config("weave", "Weave", &old, &new).unwrap();
        move_folder(&old, &new).unwrap();
        assert!(!old.exists() && !new.join("weave.toml").exists());
        let text = std::fs::read_to_string(new.join("taltho.toml")).unwrap();
        assert_eq!(
            text,
            format!("data = {}\n", toml_string(&new.display().to_string()))
        );
        std::fs::create_dir_all(&old).unwrap();
        move_folder(&old, &new).unwrap();
        assert!(old.exists() && new.join("taltho.toml").exists());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn own_lines_in_the_settings_stay() {
        let text = "# Kept by the Weave app\nsocket = \"/h/weave/boxes.sock\"\nx = \"/h/weave-2\"\nname_prefix = \"weave-box\"\n";
        assert_eq!(
            config_text("Weave", text, Path::new("/h/weave"), Path::new("/h/taltho")),
            "# Kept by the Taltho app\nsocket = \"/h/taltho/boxes.sock\"\nx = \"/h/weave-2\"\nname_prefix = \"weave-box\"\n"
        );
    }

    #[test]
    fn a_running_server_blocks_the_move() {
        let dir = std::env::temp_dir().join(format!("taltho-lock-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        wait_until_free(&dir).unwrap();
        let file = std::fs::File::create(dir.join("serve.lock")).unwrap();
        file.lock().unwrap();
        assert!(wait_until_free(&dir).is_err());
        drop(file);
        wait_until_free(&dir).unwrap();
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
