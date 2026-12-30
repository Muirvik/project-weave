//! Taltho was called Kobot until version 0.3.0. This is the only place in the server that
//! still knows that name, so that data, logins and shielded computers from then keep working.

use std::path::Path;

use rusqlite::Connection;

/// The name in cookies, file names and Docker labels until version 0.3.0.
pub const NAME: &str = "kobot";

/// Gives a database from before the new name its new file name. The caller holds the lock
/// of the data folder, so nobody else has it open.
pub fn adopt_database(data: &Path) -> Result<(), String> {
    let new = data.join("taltho.db");
    if new.exists() {
        return Ok(());
    }
    let old = data.join(format!("{NAME}.db"));
    if !old.exists() {
        return Ok(());
    }
    let say = |e: &dyn std::fmt::Display| format!("{}: {e}", old.display());
    // SQLite keeps the newest changes in a second file. They have to be in the first one
    // before it moves, because the second file belongs to the old name.
    let db = Connection::open(&old).map_err(|e| say(&e))?;
    let busy: i64 = db
        .query_row("PRAGMA wal_checkpoint(TRUNCATE)", [], |r| r.get(0))
        .map_err(|e| say(&e))?;
    db.close().map_err(|(_, e)| say(&e))?;
    let wal = data.join(format!("{NAME}.db-wal"));
    if busy != 0 || wal.metadata().is_ok_and(|m| m.len() > 0) {
        return Err(say(&"another program still uses this database"));
    }
    std::fs::rename(&old, &new).map_err(|e| say(&e))?;
    for rest in ["-wal", "-shm"] {
        let _ = std::fs::remove_file(data.join(format!("{NAME}.db{rest}")));
    }
    println!("taltho: took over {}", old.display());
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::reply::random;

    #[test]
    fn an_old_database_gets_the_new_name_with_its_last_changes() {
        let dir = std::env::temp_dir().join(format!("taltho-before-{}", random(6)));
        std::fs::create_dir_all(&dir).unwrap();
        adopt_database(&dir).unwrap();
        assert!(!dir.join("taltho.db").exists());

        // A copy taken while the last change is only in the second file, as after a crash.
        let live = dir.join("live.db");
        let db = Connection::open(&live).unwrap();
        db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA wal_autocheckpoint=0; CREATE TABLE t(a); INSERT INTO t VALUES (7);")
            .unwrap();
        std::fs::copy(&live, dir.join("kobot.db")).unwrap();
        std::fs::copy(dir.join("live.db-wal"), dir.join("kobot.db-wal")).unwrap();
        adopt_database(&dir).unwrap();
        assert!(!dir.join("kobot.db").exists() && !dir.join("kobot.db-wal").exists());
        let read = |name: &str| -> i64 {
            let db = Connection::open(dir.join(name)).unwrap();
            db.query_row("SELECT a FROM t", [], |r| r.get(0)).unwrap()
        };
        assert_eq!(read("taltho.db"), 7);

        // A database that is there already always wins.
        std::fs::write(dir.join("kobot.db"), "something else").unwrap();
        adopt_database(&dir).unwrap();
        assert_eq!(read("taltho.db"), 7);
        assert!(dir.join("kobot.db").exists());
        drop(db);
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
