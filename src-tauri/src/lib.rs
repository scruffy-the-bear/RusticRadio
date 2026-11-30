// =====================================================================
//  lib.rs — the Rust "backend" of Rustic Radio
// =====================================================================
//
// How a Tauri app is put together:
//   * The window you see (buttons, pages, colors) is built with Svelte,
//     in the `src/` folder. It runs inside a built-in web view.
//   * This Rust side runs alongside it and does the things a web page
//     isn't allowed to do: touch files, run a database, change OS settings.
//
// This file wires everything together at startup:
//   1. turns on plugins (ready-made features)
//   2. opens the database
//   3. registers our own commands so Svelte can call them
//
// Each page's Rust code lives in its own module (folder or file):
//   database.rs  – the SQLite database shared by every page
//   music/       – the Music page (library scanning, tags)
//   radio/       – the Radio page (stations, song detection, history)
//   sfx/         – the Sound Effects page (reuses the music code on sfx.db)
//   sfx_editor/  – the SFX Editor page (reads audio in, saves edited WAVs)

mod database;
mod music;
mod radio;
mod sfx;
mod sfx_editor;

use database::{Db, SfxDb};
use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        // ---- 1. Plugins: each `.plugin(...)` line switches one on ----
        .plugin(tauri_plugin_dialog::init()) // "choose a folder" windows
        .plugin(tauri_plugin_autostart::Builder::new().build()) // run on PC startup
        .plugin(tauri_plugin_store::Builder::new().build()) // small settings file (themes)
        .plugin(tauri_plugin_opener::init()) // open links/files in other programs
        .plugin(tauri_plugin_drag::init()) // drag sound files OUT into other apps
        // ---- 2. Startup work, runs once before the window shows ----
        .setup(|app| {
            // The app's private data folder, e.g. %APPDATA%\com.rusticradio.app
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;

            // Open the database (creates library.db the first time).
            let conn = database::open(&data_dir.join("library.db"))?;

            // Let the player read files from every saved music folder,
            // and from every loose file that was dragged in.
            for folder in music::library::list_folders(&conn)? {
                music::commands::allow_playback_from(app.handle(), &folder.path);
            }
            for (_, path) in music::library::loose_tracks(&conn)? {
                music::commands::allow_playback_from(app.handle(), &path);
            }

            // The sound-effects library has its own file, sfx.db, so it never
            // mixes with your music. Its folders need playback access too.
            let sfx_conn = database::open_sfx(&data_dir.join("sfx.db"))?;
            for folder in music::library::list_folders(&sfx_conn)? {
                music::commands::allow_playback_from(app.handle(), &folder.path);
            }
            for (_, path) in music::library::loose_tracks(&sfx_conn)? {
                music::commands::allow_playback_from(app.handle(), &path);
            }
            app.manage(SfxDb(Mutex::new(sfx_conn)));

            // `manage` stores the database so any command can ask for it
            // with a `State<Db>` parameter.
            app.manage(Db(Mutex::new(conn)));
            // The radio's "which song is this?" watcher (starts switched off).
            app.manage(radio::nowplaying::Watcher::default());
            Ok(())
        })
        // ---- 3. Our commands: the list of Rust functions Svelte may call ----
        .invoke_handler(tauri::generate_handler![
            music::commands::music_get_library,
            music::commands::music_list_folders,
            music::commands::music_add_folder,
            music::commands::music_remove_folder,
            music::commands::music_rescan,
            music::commands::music_import_paths,
            music::commands::music_remove_tracks,
            music::commands::music_restore_removed,
            music::commands::music_tag_tracks,
            music::commands::music_untag_tracks,
            music::commands::music_create_category,
            music::commands::music_rename_category,
            music::commands::music_delete_category,
            music::commands::music_create_tag,
            music::commands::music_rename_tag,
            music::commands::music_delete_tag,
            music::commands::music_delete_empty_tags,
            radio::commands::radio_resolve,
            radio::commands::radio_search,
            radio::commands::radio_list_stations,
            radio::commands::radio_save_station,
            radio::commands::radio_remove_station,
            radio::commands::radio_watch_start,
            radio::commands::radio_watch_stop,
            radio::commands::radio_list_history,
            radio::commands::radio_remove_history,
            radio::commands::radio_clear_history,
            sfx::commands::sfx_get_library,
            sfx::commands::sfx_list_folders,
            sfx::commands::sfx_add_folder,
            sfx::commands::sfx_remove_folder,
            sfx::commands::sfx_rescan,
            sfx::commands::sfx_import_paths,
            sfx::commands::sfx_remove_tracks,
            sfx::commands::sfx_restore_removed,
            sfx::commands::sfx_tag_tracks,
            sfx::commands::sfx_untag_tracks,
            sfx::commands::sfx_create_category,
            sfx::commands::sfx_rename_category,
            sfx::commands::sfx_delete_category,
            sfx::commands::sfx_create_tag,
            sfx::commands::sfx_rename_tag,
            sfx::commands::sfx_delete_tag,
            sfx::commands::sfx_delete_empty_tags,
            sfx_editor::commands::editor_read_file,
            sfx_editor::commands::editor_save_wav,
        ])
        // Start the app. If something goes badly wrong during startup,
        // crash with this message instead of failing silently.
        .run(tauri::generate_context!())
        .expect("error while running Rustic Radio");
}
