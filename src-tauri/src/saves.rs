//! Finds save files on Windows and hands them to the screens. It only ever reads.
use std::{fs, path::PathBuf, time::UNIX_EPOCH};

const TOO_BIG: u64 = 32 * 1024 * 1024;

fn folders_in(p: PathBuf) -> Vec<PathBuf> {
    let mut v: Vec<_> = fs::read_dir(p).into_iter().flatten().flatten().map(|e| e.path()).collect();
    v.sort();
    v
}

/// Every save slot of one game, always in the same order.
fn slots(game: &str) -> Vec<PathBuf> {
    let Some(base) = std::env::var_os("APPDATA").map(PathBuf::from) else { return vec![] };
    let named = |p: &PathBuf, start: &str, end: &str| p.file_name().and_then(|n| n.to_str()).is_some_and(|n| n.starts_with(start) && n.ends_with(end));
    match game {
        "p5r" => folders_in(base.join("SEGA/P5R/Steam")).into_iter().flat_map(|u| folders_in(u.join("savedata")))
            .filter(|p| named(p, "DATA", "")).map(|p| p.join("DATA.DAT")).filter(|p| p.is_file()).collect(),
        "p3r" => folders_in(base.join("SEGA/P3R/Steam")).into_iter().flat_map(folders_in)
            .filter(|p| named(p, "SaveData", ".sav") && p.is_file()).collect(),
        // Persona 4 Golden saves inside the Steam folder itself. A Steam that lives somewhere else needs "Choose a file".
        "p4g" => std::env::var_os("ProgramFiles(x86)").map(PathBuf::from).into_iter().flat_map(|p| folders_in(p.join("Steam/userdata")))
            .flat_map(|u| folders_in(u.join("1113000/remote"))).filter(|p| named(p, "data0", ".bin") && p.is_file()).collect(),
        _ => vec![],
    }
}

fn changed(p: &PathBuf) -> u64 {
    fs::metadata(p).and_then(|m| m.modified()).ok().and_then(|t| t.duration_since(UNIX_EPOCH).ok()).map_or(0, |d| d.as_millis() as u64)
}

/// When each slot was last saved. The folder names hold a Steam ID, so they stay on this side.
#[tauri::command(async)]
pub fn list_saves(game: String) -> Vec<u64> {
    slots(&game).iter().map(changed).collect()
}

/// The contents of one slot from that list. `saved` must still match, so a slot can't be mixed up with another.
#[tauri::command(async)]
pub fn read_save(game: String, slot: usize, saved: u64) -> Result<tauri::ipc::Response, String> {
    let list = slots(&game);
    let p = list.get(slot).filter(|p| changed(p) == saved).ok_or("moved")?;
    if fs::metadata(p).map_err(|_| "gone")?.len() > TOO_BIG {
        return Err("too big".into());
    }
    fs::read(p).map(tauri::ipc::Response::new).map_err(|_| "unreadable".into())
}
