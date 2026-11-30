// =====================================================================
//  commands.rs — the Rust functions the Music page can call
// =====================================================================
//
// `#[tauri::command]` turns a normal Rust function into something Svelte
// can call by name:
//
//     await invoke("music_get_library")
//
// (The wrappers in src/lib/music/api.ts do that calling for you.)
//
// Each command here is a thin layer: get the database, call the matching
// function in library.rs, and turn any error into text the page can show.
//
// They're `async` so Tauri runs them on a background thread. Without that,
// scanning a big folder would freeze the window until it finished.
//
// Remember: a new command must ALSO be added to the list in lib.rs.

use super::library;
use super::models::{Category, Folder, ImportReport, Library, ScanReport, Tag};
use crate::database::Db;
use std::path::Path;
use tauri::{AppHandle, Manager, State};

/// Turns any error into a String, the error type Tauri can send to Svelte.
fn to_text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

/// The page plays files through a special "asset" URL. For safety, Tauri
/// only serves files from places we explicitly allow, so every music
/// folder (and every loose file) needs to be allowed here.
pub fn allow_playback_from(app: &AppHandle, path: &str) {
    let scope = app.asset_protocol_scope();
    let result = if Path::new(path).is_dir() { scope.allow_directory(path, true) } else { scope.allow_file(path) };
    if let Err(e) = result {
        eprintln!("Couldn't allow playback from {path}: {e}");
    }
}

// ---- Library & folders ----

#[tauri::command]
pub async fn music_get_library(db: State<'_, Db>) -> Result<Library, String> {
    // .lock() waits until no one else is using the database, then gives it to us.
    let conn = db.0.lock().map_err(to_text)?;
    library::get_library(&conn).map_err(to_text)
}

#[tauri::command]
pub async fn music_list_folders(db: State<'_, Db>) -> Result<Vec<Folder>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::list_folders(&conn).map_err(to_text)
}

#[tauri::command]
pub async fn music_add_folder(app: AppHandle, db: State<'_, Db>, path: String) -> Result<ScanReport, String> {
    allow_playback_from(&app, &path);
    let mut conn = db.0.lock().map_err(to_text)?;
    library::add_folder(&mut conn, &path).map_err(to_text)
}

#[tauri::command]
pub async fn music_remove_folder(db: State<'_, Db>, folder_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::remove_folder(&conn, folder_id).map_err(to_text)
}

#[tauri::command]
pub async fn music_rescan(db: State<'_, Db>) -> Result<ScanReport, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::rescan_all(&mut conn).map_err(to_text)
}

/// Files/folders dragged in from File Explorer. `tag_id` is the tag they
/// were dropped on, or None if they were dropped somewhere else.
#[tauri::command]
pub async fn music_import_paths(
    app: AppHandle,
    db: State<'_, Db>,
    paths: Vec<String>,
    tag_id: Option<i64>,
) -> Result<ImportReport, String> {
    for path in &paths {
        allow_playback_from(&app, path);
    }
    let mut conn = db.0.lock().map_err(to_text)?;
    library::import_paths(&mut conn, &paths, tag_id).map_err(to_text)
}

#[tauri::command]
pub async fn music_remove_tracks(db: State<'_, Db>, track_ids: Vec<i64>) -> Result<usize, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::remove_tracks(&mut conn, &track_ids).map_err(to_text)
}

/// Brings back every file removed from the app.
#[tauri::command]
pub async fn music_restore_removed(db: State<'_, Db>) -> Result<ScanReport, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::restore_removed(&mut conn).map_err(to_text)
}

// ---- Tagging songs ----

#[tauri::command]
pub async fn music_tag_tracks(db: State<'_, Db>, track_ids: Vec<i64>, tag_id: i64) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::tag_tracks(&mut conn, &track_ids, tag_id).map_err(to_text)
}

#[tauri::command]
pub async fn music_untag_tracks(db: State<'_, Db>, track_ids: Vec<i64>, tag_id: i64) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::untag_tracks(&mut conn, &track_ids, tag_id).map_err(to_text)
}

// ---- Categories ----

#[tauri::command]
pub async fn music_create_category(db: State<'_, Db>, name: String) -> Result<Category, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::create_category(&conn, &name).map_err(to_text)
}

#[tauri::command]
pub async fn music_rename_category(db: State<'_, Db>, category_id: i64, name: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::rename_category(&conn, category_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn music_delete_category(db: State<'_, Db>, category_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_category(&conn, category_id).map_err(to_text)
}

// ---- Tags ----

#[tauri::command]
pub async fn music_create_tag(db: State<'_, Db>, category_id: i64, name: String) -> Result<Tag, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::create_tag(&conn, category_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn music_rename_tag(db: State<'_, Db>, tag_id: i64, name: String) -> Result<i64, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::rename_tag(&mut conn, tag_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn music_delete_tag(db: State<'_, Db>, tag_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_tag(&conn, tag_id).map_err(to_text)
}

#[tauri::command]
pub async fn music_delete_empty_tags(db: State<'_, Db>, category_id: i64) -> Result<usize, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_empty_tags(&conn, category_id).map_err(to_text)
}
