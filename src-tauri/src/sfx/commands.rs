// =====================================================================
//  commands.rs — the Rust functions the Sound Effects page can call
// =====================================================================
//
// These are the same commands as music/commands.rs, with two differences:
//   * names start with `sfx_` instead of `music_`
//   * they ask for `State<SfxDb>` (sfx.db) instead of `State<Db>` (library.db)
//
// The real work happens in music/library.rs, shared by both pages.
// The Svelte side calls these through src/lib/sfx/api.ts.
//
// Remember: a new command must ALSO be added to the list in lib.rs.

use crate::database::SfxDb;
use crate::music::commands::allow_playback_from;
use crate::music::library;
use crate::music::models::{Category, Folder, ImportReport, Library, ScanReport, Tag};
use tauri::{AppHandle, State};

/// Turns any error into a String, the error type Tauri can send to Svelte.
fn to_text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// ---- Library & folders ----

#[tauri::command]
pub async fn sfx_get_library(db: State<'_, SfxDb>) -> Result<Library, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::get_library(&conn).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_list_folders(db: State<'_, SfxDb>) -> Result<Vec<Folder>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::list_folders(&conn).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_add_folder(app: AppHandle, db: State<'_, SfxDb>, path: String) -> Result<ScanReport, String> {
    allow_playback_from(&app, &path);
    let mut conn = db.0.lock().map_err(to_text)?;
    library::add_folder(&mut conn, &path).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_remove_folder(db: State<'_, SfxDb>, folder_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::remove_folder(&conn, folder_id).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_rescan(db: State<'_, SfxDb>) -> Result<ScanReport, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::rescan_all(&mut conn).map_err(to_text)
}

/// Files/folders dragged in from File Explorer (or dragged back in from
/// this page), optionally dropped on a tag.
#[tauri::command]
pub async fn sfx_import_paths(
    app: AppHandle,
    db: State<'_, SfxDb>,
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
pub async fn sfx_remove_tracks(db: State<'_, SfxDb>, track_ids: Vec<i64>) -> Result<usize, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::remove_tracks(&mut conn, &track_ids).map_err(to_text)
}

/// Brings back every file removed from the app.
#[tauri::command]
pub async fn sfx_restore_removed(db: State<'_, SfxDb>) -> Result<ScanReport, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::restore_removed(&mut conn).map_err(to_text)
}

// ---- Tagging sounds ----

#[tauri::command]
pub async fn sfx_tag_tracks(db: State<'_, SfxDb>, track_ids: Vec<i64>, tag_id: i64) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::tag_tracks(&mut conn, &track_ids, tag_id).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_untag_tracks(db: State<'_, SfxDb>, track_ids: Vec<i64>, tag_id: i64) -> Result<(), String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::untag_tracks(&mut conn, &track_ids, tag_id).map_err(to_text)
}

// ---- Categories ----

#[tauri::command]
pub async fn sfx_create_category(db: State<'_, SfxDb>, name: String) -> Result<Category, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::create_category(&conn, &name).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_rename_category(db: State<'_, SfxDb>, category_id: i64, name: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::rename_category(&conn, category_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_delete_category(db: State<'_, SfxDb>, category_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_category(&conn, category_id).map_err(to_text)
}

// ---- Tags ----

#[tauri::command]
pub async fn sfx_create_tag(db: State<'_, SfxDb>, category_id: i64, name: String) -> Result<Tag, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::create_tag(&conn, category_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_rename_tag(db: State<'_, SfxDb>, tag_id: i64, name: String) -> Result<i64, String> {
    let mut conn = db.0.lock().map_err(to_text)?;
    library::rename_tag(&mut conn, tag_id, &name).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_delete_tag(db: State<'_, SfxDb>, tag_id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_tag(&conn, tag_id).map_err(to_text)
}

#[tauri::command]
pub async fn sfx_delete_empty_tags(db: State<'_, SfxDb>, category_id: i64) -> Result<usize, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::delete_empty_tags(&conn, category_id).map_err(to_text)
}
