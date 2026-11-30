// =====================================================================
//  commands.rs — the Rust functions the Radio page can call
// =====================================================================
//
// Thin wrappers, like music/commands.rs: grab the database (if needed),
// call into library.rs / resolver.rs / nowplaying.rs, and turn errors into text.
// Typed wrappers for Svelte live in src/lib/radio/api.ts.
//
// Remember: a new command must ALSO be added to the list in lib.rs.

use super::library;
use super::models::{ResolvedStation, SavedStation, SearchResult, SongInfo};
use super::nowplaying::Watcher;
use super::resolver;
use crate::database::Db;
use tauri::{AppHandle, State};

fn to_text(e: impl std::fmt::Display) -> String {
    e.to_string()
}

// ---- Finding stations ----

/// Looks up a pasted link (or iHeart station number) and returns a station ready to play.
#[tauri::command]
pub async fn radio_resolve(text: String) -> Result<ResolvedStation, String> {
    // Downloading can take a few seconds. `spawn_blocking` runs it on a
    // helper thread made for slow work, so the app stays responsive.
    tauri::async_runtime::spawn_blocking(move || resolver::resolve_station(&text, resolver::fetch_text))
        .await
        .map_err(to_text)?
}

/// Searches iHeartRadio for stations by name, city, genre ...
#[tauri::command]
pub async fn radio_search(query: String) -> Result<Vec<SearchResult>, String> {
    tauri::async_runtime::spawn_blocking(move || resolver::search_stations(&query, resolver::fetch_text))
        .await
        .map_err(to_text)?
}

// ---- Saved stations ----

#[tauri::command]
pub async fn radio_list_stations(db: State<'_, Db>) -> Result<Vec<SavedStation>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::list_stations(&conn).map_err(to_text)
}

/// Saves a station and returns the updated list.
#[tauri::command]
pub async fn radio_save_station(db: State<'_, Db>, station: ResolvedStation) -> Result<Vec<SavedStation>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::save_station(&conn, &station).map_err(to_text)?;
    library::list_stations(&conn).map_err(to_text)
}

/// Removes a saved station and returns the updated list.
#[tauri::command]
pub async fn radio_remove_station(db: State<'_, Db>, id: i64) -> Result<Vec<SavedStation>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::remove_station(&conn, id).map_err(to_text)?;
    library::list_stations(&conn).map_err(to_text)
}

// ---- Now playing + song history ----

/// Starts listening for song names on this stream (stops any earlier one).
#[tauri::command]
pub async fn radio_watch_start(
    app: AppHandle,
    watcher: State<'_, Watcher>,
    stream_url: String,
    station_name: String,
) -> Result<(), String> {
    watcher.start(app, stream_url, station_name);
    Ok(())
}

/// Stops listening for song names (when the radio stops or music starts).
#[tauri::command]
pub async fn radio_watch_stop(watcher: State<'_, Watcher>) -> Result<(), String> {
    watcher.stop();
    Ok(())
}

#[tauri::command]
pub async fn radio_list_history(db: State<'_, Db>) -> Result<Vec<SongInfo>, String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::list_history(&conn).map_err(to_text)
}

#[tauri::command]
pub async fn radio_remove_history(db: State<'_, Db>, id: i64) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::remove_history(&conn, id).map_err(to_text)
}

#[tauri::command]
pub async fn radio_clear_history(db: State<'_, Db>) -> Result<(), String> {
    let conn = db.0.lock().map_err(to_text)?;
    library::clear_history(&conn).map_err(to_text)
}
