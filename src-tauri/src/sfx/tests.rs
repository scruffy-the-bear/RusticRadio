// =====================================================================
//  tests.rs — automatic checks for the sound-effects database
// =====================================================================
//
// The library logic itself is already tested in music/tests.rs. Here we
// check the parts that are new for SFX: that sfx.db is set up correctly,
// survives being reopened, and stays separate from the music library.
//
// Run with:   cargo test    (inside the src-tauri folder)

use crate::database;
use crate::music::library;
use std::fs;

/// Is there a table called `name` in this database?
fn has_table(conn: &rusqlite::Connection, name: &str) -> bool {
    let n: i64 = conn
        .query_row("SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = ?1", [name], |r| r.get(0))
        .unwrap();
    n > 0
}

#[test]
fn a_new_sfx_db_has_library_tables_and_favorites_but_no_radio_tables() {
    let dir = tempfile::tempdir().unwrap();
    let conn = database::open_sfx(&dir.path().join("sfx.db")).unwrap();

    for table in ["folders", "tracks", "categories", "tags", "track_tags"] {
        assert!(has_table(&conn, table), "missing table {table}");
    }
    assert!(!has_table(&conn, "radio_stations"), "sfx.db shouldn't have radio tables");

    let lib = library::get_library(&conn).unwrap();
    assert!(lib.categories.iter().any(|c| c.builtin && c.name == "Favorites"));

    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
    assert_eq!(version, 3);
}

#[test]
fn reopening_sfx_db_keeps_sounds_and_tags() {
    let dir = tempfile::tempdir().unwrap();
    let sounds = dir.path().join("sounds");
    fs::create_dir(&sounds).unwrap();
    // Not real audio, but the scanner only needs the right extension
    // (unreadable files get their file name as the title).
    fs::write(sounds.join("whoosh.wav"), b"x").unwrap();
    let db_path = dir.path().join("sfx.db");

    {
        let mut conn = database::open_sfx(&db_path).unwrap();
        library::add_folder(&mut conn, &sounds.to_string_lossy()).unwrap();
        let category = library::create_category(&conn, "type").unwrap();
        let tag = library::create_tag(&conn, category.id, "Whoosh").unwrap();
        let track_id = library::get_library(&conn).unwrap().tracks[0].id;
        library::tag_tracks(&mut conn, &[track_id], tag.id).unwrap();
    } // the connection closes here, like quitting the app

    // Open it again, like starting the app the next day.
    let conn = database::open_sfx(&db_path).unwrap();
    let lib = library::get_library(&conn).unwrap();
    assert_eq!(lib.tracks.len(), 1);
    assert_eq!(lib.tracks[0].title, "whoosh");
    let whoosh = lib.tags.iter().find(|t| t.name == "Whoosh").expect("tag should survive");
    assert!(lib.tracks[0].tag_ids.contains(&whoosh.id));
    // Still exactly the two built-in categories (setup didn't add more copies).
    assert_eq!(lib.categories.iter().filter(|c| c.builtin).count(), 2);
}

#[test]
fn sound_effects_and_music_are_stored_separately() {
    let dir = tempfile::tempdir().unwrap();
    let sounds = dir.path().join("sounds");
    fs::create_dir(&sounds).unwrap();
    fs::write(sounds.join("boom.wav"), b"x").unwrap();

    let music = database::open(&dir.path().join("library.db")).unwrap();
    let mut sfx = database::open_sfx(&dir.path().join("sfx.db")).unwrap();

    library::add_folder(&mut sfx, &sounds.to_string_lossy()).unwrap();
    library::create_category(&sfx, "type").unwrap();

    assert_eq!(library::get_library(&sfx).unwrap().tracks.len(), 1);
    // The music library didn't see any of it.
    let music_lib = library::get_library(&music).unwrap();
    assert!(music_lib.tracks.is_empty());
    assert!(library::list_folders(&music).unwrap().is_empty());
    assert!(!music_lib.categories.iter().any(|c| c.name == "type"));
}

#[test]
fn sfx_version_1_files_gain_the_removed_files_table() {
    let dir = tempfile::tempdir().unwrap();
    let db_path = dir.path().join("sfx.db");
    {
        // An sfx.db exactly as the first version of the SFX page left it.
        let conn = database::open_sfx(&db_path).unwrap();
        conn.execute_batch(
            "DROP TABLE removed_files; PRAGMA user_version = 1;
             INSERT INTO tracks (path, title) VALUES ('C:/boom.wav', 'boom');",
        )
        .unwrap();
    }
    let conn = database::open_sfx(&db_path).unwrap();
    assert!(has_table(&conn, "removed_files"));
    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
    assert_eq!(version, 3);
    assert_eq!(library::get_library(&conn).unwrap().tracks[0].title, "boom");
}

// ---- The built-in "SFXs → All" tag (sfx version 3) ----

#[test]
fn every_sound_gets_the_all_tag_and_no_tags_from_its_metadata() {
    let dir = tempfile::tempdir().unwrap();
    let sounds = dir.path().join("sounds");
    fs::create_dir(&sounds).unwrap();
    fs::write(sounds.join("boom.wav"), b"x").unwrap();
    let mut conn = database::open_sfx(&dir.path().join("sfx.db")).unwrap();
    library::add_folder(&mut conn, &sounds.to_string_lossy()).unwrap();

    let lib = library::get_library(&conn).unwrap();
    let names: Vec<_> = lib.categories.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["Favorites", "SFXs"]); // nothing made up from the file
    assert_eq!(lib.tracks[0].tag_ids, vec![lib.all_tag_id]);
    let all = lib.tags.iter().find(|t| t.id == lib.all_tag_id).unwrap();
    assert_eq!(all.name, "All");
    assert!(all.builtin);
}

#[test]
fn the_all_tag_and_its_category_cannot_be_removed() {
    let dir = tempfile::tempdir().unwrap();
    let sounds = dir.path().join("sounds");
    fs::create_dir(&sounds).unwrap();
    fs::write(sounds.join("boom.wav"), b"x").unwrap();
    let mut conn = database::open_sfx(&dir.path().join("sfx.db")).unwrap();
    library::add_folder(&mut conn, &sounds.to_string_lossy()).unwrap();
    let lib = library::get_library(&conn).unwrap();
    let all = lib.tags.iter().find(|t| t.id == lib.all_tag_id).unwrap().clone();
    let ids: Vec<i64> = lib.tracks.iter().map(|t| t.id).collect();

    assert!(library::untag_tracks(&mut conn, &ids, all.id).is_err());
    assert!(library::delete_tag(&conn, all.id).is_err());
    assert!(library::rename_tag(&mut conn, all.id, "Everything").is_err());
    assert!(library::delete_category(&conn, all.category_id).is_err());
    assert!(library::rename_category(&conn, all.category_id, "Sounds").is_err());
    assert!(library::create_tag(&conn, all.category_id, "Extra").is_err());

    let lib = library::get_library(&conn).unwrap();
    assert_eq!(lib.tracks[0].tag_ids, vec![all.id]); // still has it
}

#[test]
fn upgrading_deletes_the_old_metadata_categories_and_tags_everything_all() {
    let dir = tempfile::tempdir().unwrap();
    let db_path = dir.path().join("sfx.db");
    {
        // An sfx.db as version 2 left it: auto-made genre/artist tags, and a
        // category you made yourself.
        let conn = database::open_sfx(&db_path).unwrap();
        conn.execute_batch(
            "DELETE FROM track_tags; DELETE FROM tags WHERE name = 'All';
             DELETE FROM categories WHERE name = 'SFXs';
             PRAGMA user_version = 2;
             INSERT INTO tracks (id, path, title) VALUES (1, 'C:/boom.wav', 'boom');
             INSERT INTO categories (id, name) VALUES (50, 'genre'), (51, 'Artist'), (52, 'type');
             INSERT INTO tags (id, category_id, name) VALUES (60, 50, 'Rock'), (61, 51, 'Someone'), (62, 52, 'Impact');
             INSERT INTO track_tags VALUES (1, 60), (1, 61), (1, 62);",
        )
        .unwrap();
    }
    let conn = database::open_sfx(&db_path).unwrap();
    let lib = library::get_library(&conn).unwrap();

    let names: Vec<_> = lib.categories.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["Favorites", "SFXs", "type"]); // genre + Artist gone, yours kept
    let mut tags = lib.tracks[0].tag_ids.clone();
    tags.sort();
    let mut expected = vec![62, lib.all_tag_id];
    expected.sort();
    assert_eq!(tags, expected); // "Impact" kept, "All" added
}
