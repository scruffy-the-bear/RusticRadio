// =====================================================================
//  tests.rs — automatic checks for the music library code
// =====================================================================
//
// Run them with:   cargo test    (inside the src-tauri folder)
//
// Each `#[test]` function builds a throwaway folder of fake songs and a
// throwaway in-memory database, then checks the library code does the
// right thing. If a later change breaks something, these will catch it.

use super::library;
use crate::database;
use rusqlite::Connection;
use std::fs;
use std::path::Path;

/// Writes a tiny, valid, silent .wav file (0.1 seconds long).
fn write_silent_wav(path: &Path) {
    let sample_rate: u32 = 8000;
    let samples = vec![0u8; 800]; // 800 samples of silence, 8-bit mono
    let mut bytes = Vec::new();
    bytes.extend(b"RIFF");
    bytes.extend((36 + samples.len() as u32).to_le_bytes());
    bytes.extend(b"WAVEfmt ");
    bytes.extend(16u32.to_le_bytes()); // size of the format block
    bytes.extend(1u16.to_le_bytes()); // format: plain PCM
    bytes.extend(1u16.to_le_bytes()); // channels: mono
    bytes.extend(sample_rate.to_le_bytes());
    bytes.extend(sample_rate.to_le_bytes()); // bytes per second
    bytes.extend(1u16.to_le_bytes()); // bytes per sample
    bytes.extend(8u16.to_le_bytes()); // bits per sample
    bytes.extend(b"data");
    bytes.extend((samples.len() as u32).to_le_bytes());
    bytes.extend(samples);
    fs::write(path, bytes).unwrap();
}

/// A fresh database that only lives in memory, so tests never touch your real one.
fn test_db() -> Connection {
    let mut conn = Connection::open_in_memory().unwrap();
    database::setup(&mut conn).unwrap();
    conn
}

/// Shorthand: path → String.
fn s(path: &Path) -> String {
    path.to_string_lossy().to_string()
}

/// Ids of every track in the library, in list order.
fn all_ids(conn: &Connection) -> Vec<i64> {
    library::get_library(conn).unwrap().tracks.iter().map(|t| t.id).collect()
}

#[test]
fn scanning_finds_audio_in_subfolders_and_ignores_other_files() {
    let dir = tempfile::tempdir().unwrap();
    fs::create_dir(dir.path().join("Album A")).unwrap();
    write_silent_wav(&dir.path().join("Song One.wav"));
    write_silent_wav(&dir.path().join("Album A").join("Song Two.WAV"));
    fs::write(dir.path().join("cover.jpg"), b"not audio").unwrap();

    let mut conn = test_db();
    let report = library::add_folder(&mut conn, &s(dir.path())).unwrap();
    assert_eq!(report.added, 2);

    let lib = library::get_library(&conn).unwrap();
    let mut titles: Vec<_> = lib.tracks.iter().map(|t| t.title.as_str()).collect();
    titles.sort();
    // No title inside the files, so the file name is used.
    assert_eq!(titles, ["Song One", "Song Two"]);
    assert!(lib.tracks[0].duration > 0.0);
}

#[test]
fn a_new_library_has_a_protected_favorites_category() {
    let conn = test_db();
    let lib = library::get_library(&conn).unwrap();
    let favorites = lib.categories.iter().find(|c| c.builtin).expect("Favorites should exist");
    assert_eq!(favorites.name, "Favorites");
    let favorite_tag = lib.tags.iter().find(|t| t.builtin).expect("Favorite tag should exist");

    // None of these are allowed.
    assert!(library::rename_category(&conn, favorites.id, "Faves").is_err());
    assert!(library::delete_category(&conn, favorites.id).is_err());
    assert!(library::create_tag(&conn, favorites.id, "Extra").is_err());
    assert!(library::delete_tag(&conn, favorite_tag.id).is_err());
}

#[test]
fn categories_and_tags_can_be_created_renamed_and_deleted() {
    let mut conn = test_db();
    let mood = library::create_category(&conn, "  Mood ").unwrap();
    assert_eq!(mood.name, "Mood"); // spaces trimmed

    // Same name with different capitals is a duplicate.
    assert!(library::create_category(&conn, "mood").is_err());
    assert!(library::create_category(&conn, "   ").is_err());

    let chill = library::create_tag(&conn, mood.id, "chill").unwrap();
    library::rename_tag(&mut conn, chill.id, "Chill").unwrap(); // just changing capitals is fine
    library::rename_category(&conn, mood.id, "Vibe").unwrap();

    let lib = library::get_library(&conn).unwrap();
    assert!(lib.categories.iter().any(|c| c.name == "Vibe"));
    assert!(lib.tags.iter().any(|t| t.name == "Chill" && t.category_id == mood.id));

    // Deleting the category deletes its tags too.
    library::delete_category(&conn, mood.id).unwrap();
    let lib = library::get_library(&conn).unwrap();
    assert!(!lib.tags.iter().any(|t| t.id == chill.id));
}

#[test]
fn renaming_a_tag_to_an_existing_name_merges_them() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("a.wav"));
    write_silent_wav(&dir.path().join("b.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();
    let ids = all_ids(&conn);

    let genre = library::create_category(&conn, "genre").unwrap();
    let hip_hop = library::create_tag(&conn, genre.id, "Hip Hop").unwrap();
    let typo = library::create_tag(&conn, genre.id, "Hip-Hop").unwrap();
    library::tag_tracks(&mut conn, &ids[..1], hip_hop.id).unwrap();
    library::tag_tracks(&mut conn, &ids[1..], typo.id).unwrap();

    let remaining = library::rename_tag(&mut conn, typo.id, "hip hop").unwrap();
    assert_eq!(remaining, hip_hop.id);

    let lib = library::get_library(&conn).unwrap();
    assert!(lib.tracks.iter().all(|t| t.tag_ids.contains(&hip_hop.id)));
    assert!(!lib.tags.iter().any(|t| t.id == typo.id));
}

#[test]
fn tags_stay_when_removed_from_every_song_until_cleaned_up() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("a.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();
    let ids = all_ids(&conn);

    let mood = library::create_category(&conn, "mood").unwrap();
    let rainy = library::create_tag(&conn, mood.id, "rainy").unwrap();
    library::tag_tracks(&mut conn, &ids, rainy.id).unwrap();
    library::untag_tracks(&mut conn, &ids, rainy.id).unwrap();

    // Still there (you might want it again later)...
    assert!(library::get_library(&conn).unwrap().tags.iter().any(|t| t.id == rainy.id));
    // ...until you ask for empty tags to be removed.
    assert_eq!(library::delete_empty_tags(&conn, mood.id).unwrap(), 1);
}

#[test]
fn rescan_picks_up_new_files_and_forgets_deleted_ones() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("keep.wav"));
    write_silent_wav(&dir.path().join("delete-me.wav"));

    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();

    fs::remove_file(dir.path().join("delete-me.wav")).unwrap();
    write_silent_wav(&dir.path().join("new.wav"));

    let report = library::rescan_all(&mut conn).unwrap();
    assert_eq!((report.added, report.removed), (1, 1));
    assert_eq!(all_ids(&conn).len(), 2);
}

#[test]
fn removing_a_folder_removes_its_tracks_but_never_files() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("x.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();

    let folder = library::list_folders(&conn).unwrap().remove(0);
    library::remove_folder(&conn, folder.id).unwrap();

    assert!(all_ids(&conn).is_empty());
    assert!(dir.path().join("x.wav").exists(), "real files must never be deleted");
}

#[test]
fn dropping_loose_files_on_a_tag_adds_and_tags_them() {
    let outside = tempfile::tempdir().unwrap();
    write_silent_wav(&outside.path().join("download.wav"));
    fs::write(outside.path().join("readme.txt"), b"not audio").unwrap();

    let mut conn = test_db();
    let mood = library::create_category(&conn, "mood").unwrap();
    let hype = library::create_tag(&conn, mood.id, "hype").unwrap();

    let paths = vec![s(&outside.path().join("download.wav")), s(&outside.path().join("readme.txt"))];
    let report = library::import_paths(&mut conn, &paths, Some(hype.id)).unwrap();
    assert_eq!((report.added, report.tagged), (1, 1));

    let lib = library::get_library(&conn).unwrap();
    assert_eq!(lib.tracks.len(), 1);
    assert_eq!(lib.tracks[0].folder_id, None, "outside your folders = loose file");
    assert_eq!(lib.tracks[0].tag_ids, vec![lib.all_tag_id, hype.id]); // "All" + the tag it was dropped on

    // Dropping the same file again doesn't add a duplicate.
    let again = library::import_paths(&mut conn, &paths[..1], None).unwrap();
    assert_eq!(again.added, 0);
}

#[test]
fn dropping_a_subfolder_of_the_library_tags_without_duplicating() {
    let lib_dir = tempfile::tempdir().unwrap();
    let sub = lib_dir.path().join("Album");
    fs::create_dir(&sub).unwrap();
    write_silent_wav(&lib_dir.path().join("top.wav"));
    write_silent_wav(&sub.join("in-album.wav"));

    let mut conn = test_db();
    library::add_folder(&mut conn, &s(lib_dir.path())).unwrap();
    let genre = library::create_category(&conn, "genre").unwrap();
    let jazz = library::create_tag(&conn, genre.id, "jazz").unwrap();

    let report = library::import_paths(&mut conn, &[s(&sub)], Some(jazz.id)).unwrap();
    assert_eq!((report.added, report.tagged), (0, 1));
    assert_eq!(library::list_folders(&conn).unwrap().len(), 1, "no extra folder added");

    let lib = library::get_library(&conn).unwrap();
    let tagged: Vec<_> = lib.tracks.iter().filter(|t| t.tag_ids.contains(&jazz.id)).map(|t| t.title.as_str()).collect();
    assert_eq!(tagged, ["in-album"]);
}

#[test]
fn old_version_1_databases_are_upgraded_without_losing_tags() {
    // Build a database the way version 1 of the app did.
    let mut conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(
        "
        CREATE TABLE folders (id INTEGER PRIMARY KEY, path TEXT NOT NULL UNIQUE);
        CREATE TABLE tracks (id INTEGER PRIMARY KEY, folder_id INTEGER NOT NULL REFERENCES folders(id) ON DELETE CASCADE,
            path TEXT NOT NULL UNIQUE, title TEXT NOT NULL, artist TEXT, album TEXT, duration REAL NOT NULL DEFAULT 0);
        CREATE TABLE tags (id INTEGER PRIMARY KEY, category TEXT NOT NULL, name TEXT NOT NULL,
            UNIQUE (category COLLATE NOCASE, name COLLATE NOCASE));
        CREATE TABLE track_tags (track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
            tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE, PRIMARY KEY (track_id, tag_id));
        INSERT INTO folders VALUES (1, 'C:\\Music');
        INSERT INTO tracks VALUES (1, 1, 'C:\\Music\\a.mp3', 'Song A', 'Band', NULL, 100);
        INSERT INTO tags VALUES (7, 'style', 'Rock'), (8, 'mood', 'chill');
        INSERT INTO track_tags VALUES (1, 7), (1, 8);
        ",
    )
    .unwrap();

    database::setup(&mut conn).unwrap();

    let lib = library::get_library(&conn).unwrap();
    let names: Vec<_> = lib.categories.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["Favorites", "Music", "mood", "style"]);
    assert_eq!(lib.tracks[0].tag_ids.len(), 3, "song keeps both its tags, and gets All");
    let rock = lib.tags.iter().find(|t| t.name == "Rock").unwrap();
    assert_eq!(rock.id, 7, "tag ids are kept");

    // Running setup again (next app start) changes nothing.
    database::setup(&mut conn).unwrap();
    assert_eq!(library::get_library(&conn).unwrap().tags.len(), 4); // Favorite, All, Rock, chill
}

// ---- Removing files from the app (version 4) ----

#[test]
fn removed_tracks_stay_removed_after_a_rescan_but_files_stay_on_disk() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("Keep.wav"));
    write_silent_wav(&dir.path().join("Remove Me.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();

    let lib = library::get_library(&conn).unwrap();
    let id = lib.tracks.iter().find(|t| t.title == "Remove Me").unwrap().id;
    assert_eq!(library::remove_tracks(&mut conn, &[id]).unwrap(), 1);

    library::rescan_all(&mut conn).unwrap();
    let lib = library::get_library(&conn).unwrap();
    let titles: Vec<_> = lib.tracks.iter().map(|t| t.title.as_str()).collect();
    assert_eq!(titles, ["Keep"]); // didn't come back
    assert_eq!(lib.removed_count, 1);
    assert!(dir.path().join("Remove Me.wav").exists()); // the file is untouched
}

#[test]
fn removed_tracks_can_be_brought_back() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("A.wav"));
    write_silent_wav(&dir.path().join("B.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();
    let ids = all_ids(&conn);
    library::remove_tracks(&mut conn, &ids).unwrap(); // bulk: both at once
    assert!(all_ids(&conn).is_empty());

    let report = library::restore_removed(&mut conn).unwrap();
    assert_eq!(report.added, 2);
    let lib = library::get_library(&conn).unwrap();
    assert_eq!(lib.tracks.len(), 2);
    assert_eq!(lib.removed_count, 0);
}

#[test]
fn dragging_a_removed_file_in_again_brings_it_back() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("Again.wav");
    write_silent_wav(&file);
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();
    let ids = all_ids(&conn);
    library::remove_tracks(&mut conn, &ids).unwrap();

    library::import_paths(&mut conn, &[s(&file)], None).unwrap();
    assert_eq!(all_ids(&conn).len(), 1);
    // And it stays after a rescan.
    library::rescan_all(&mut conn).unwrap();
    assert_eq!(all_ids(&conn).len(), 1);
}

#[test]
fn removing_a_track_removes_its_tags_and_loose_files_are_not_remembered() {
    let dir = tempfile::tempdir().unwrap();
    let file = dir.path().join("Loose.wav");
    write_silent_wav(&file);
    let mut conn = test_db();
    library::import_paths(&mut conn, &[s(&file)], None).unwrap(); // a loose file
    let category = library::create_category(&conn, "mood").unwrap();
    let tag = library::create_tag(&conn, category.id, "calm").unwrap();
    let ids = all_ids(&conn);
    library::tag_tracks(&mut conn, &ids, tag.id).unwrap();

    library::remove_tracks(&mut conn, &ids).unwrap();
    let links: i64 = conn.query_row("SELECT COUNT(*) FROM track_tags", [], |r| r.get(0)).unwrap();
    assert_eq!(links, 0);
    // Loose files never come back by themselves, so there's nothing to remember.
    assert_eq!(library::get_library(&conn).unwrap().removed_count, 0);
    assert!(file.exists());
}

#[test]
fn version_3_libraries_gain_the_removed_files_table_and_keep_their_music() {
    let mut conn = Connection::open_in_memory().unwrap();
    database::setup(&mut conn).unwrap();
    conn.execute_batch(
        "DROP TABLE removed_files; PRAGMA user_version = 3;
         INSERT INTO tracks (path, title) VALUES ('C:/a.mp3', 'Kept');",
    )
    .unwrap();

    database::setup(&mut conn).unwrap();

    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
    assert_eq!(version, 5); // climbs all the way to the newest version
    let lib = library::get_library(&conn).unwrap();
    assert_eq!(lib.tracks[0].title, "Kept");
    assert_eq!(lib.removed_count, 0);
}

// ---- The built-in "Music → All" tag (version 5) ----

#[test]
fn every_song_gets_the_all_tag_and_no_artist_album_genre_tags() {
    let dir = tempfile::tempdir().unwrap();
    write_silent_wav(&dir.path().join("Song.wav"));
    let mut conn = test_db();
    library::add_folder(&mut conn, &s(dir.path())).unwrap();

    let lib = library::get_library(&conn).unwrap();
    let names: Vec<_> = lib.categories.iter().map(|c| c.name.as_str()).collect();
    assert_eq!(names, ["Favorites", "Music"]);
    assert_eq!(lib.tracks[0].tag_ids, vec![lib.all_tag_id]);
    assert_ne!(lib.all_tag_id, lib.favorite_tag_id);
}
