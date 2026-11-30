// =====================================================================
//  database.rs — opens the app's SQLite database and keeps its tables up to date
// =====================================================================
//
// SQLite is a whole database stored in ONE file (library.db, in the
// app-data folder). We use it instead of JSON because a music library can
// hold tens of thousands of songs, and a database can search, filter and
// update them quickly.
//
// A database is made of TABLES (think spreadsheets). Ours:
//
//   folders      one row per music folder you've added
//   tracks       one row per audio file
//   categories   one row per category: genre, artist, mood, Favorites ...
//   tags         one row per tag, e.g. "Metal" inside the "genre" category
//   track_tags   connects tracks to tags: "track 5 has tag 12".
//                This is how one song can have many tags, and
//                one tag can be on many songs.
//   removed_files  files you removed from the app (right-click → Remove)
//                that are inside a library folder. Without this list, the
//                next rescan would just find them and add them back.
//
// ---- Schema versions ("migrations") ----
// When the app changes how data is stored, people who already have a
// library.db need their file upgraded, not wiped. SQLite has a free
// number slot called `user_version` that we use to remember which layout
// a file has. On startup we check it and upgrade step by step.
//
//   version 1  first layout (tags stored their category as plain text)
//   version 2  categories get their own table (so empty ones can exist),
//              a built-in Favorites category, and songs can be added
//              without being inside a library folder ("loose" files)
//   version 3  Radio page: saved stations and song history tables
//   version 4  the removed_files table
//   version 5  files are no longer tagged from their metadata. The old
//              artist/album/genre categories are deleted, and a built-in
//              "Music" category with an "All" tag is added to every song
//
// ---- The Sound Effects database (sfx.db) ----
// Sound effects live in a SECOND file, sfx.db, so they never mix with your
// music. It uses the exact same tables as the music part of library.db
// (folders, tracks, categories, tags, track_tags), which means all the code
// in music/library.rs works on it unchanged. It has its own version numbers:
//
//   sfx version 1  the same layout as library.db version 2 (no radio tables)
//   sfx version 2  the removed_files table
//   sfx version 3  like library.db version 5, with a built-in "SFXs" category
//
// ---- The built-in "All" tag ----
// Every file in a library ALWAYS has one tag: "All", inside a category that
// can't be renamed or deleted ("Music" in library.db, "SFXs" in sfx.db).
// That way no file is ever without a tag. The app hides it from a file's own
// tag list, since every file has it.

use rusqlite::Connection;
use std::path::Path;
use std::sync::Mutex;

/// The database connection, shared by the whole app.
///
/// Wrapped in a `Mutex` ("mutual exclusion") so only one piece of code can
/// use it at a time. Tauri can run commands on several threads at once,
/// and two of them writing at the same moment would be a problem.
pub struct Db(pub Mutex<Connection>);

/// The layout version this code expects.
const CURRENT_VERSION: i32 = 5;

/// The sound-effects database (sfx.db). Same idea as `Db`, but a separate
/// type so Tauri can tell the two apart: a command asks for `State<SfxDb>`
/// to get this one.
pub struct SfxDb(pub Mutex<Connection>);

/// The layout version the sfx.db code expects.
const SFX_CURRENT_VERSION: i32 = 3;

/// Name of the built-in category that can't be renamed or deleted.
pub const FAVORITES_CATEGORY: &str = "Favorites";
/// The single hidden tag inside it. A song is a favorite if it has this tag.
pub const FAVORITE_TAG: &str = "Favorite";

/// The always-there category of each library, holding the "All" tag.
pub const MUSIC_ALL_CATEGORY: &str = "Music";
pub const SFX_ALL_CATEGORY: &str = "SFXs";
/// The tag every file has.
pub const ALL_TAG: &str = "All";

/// The categories that used to be filled in automatically from files'
/// metadata. Deleted once, by the version 5 (sfx: 3) upgrade.
const OLD_AUTO_CATEGORIES: [&str; 3] = ["artist", "album", "genre"];

/// Opens (or creates) the database file and brings it up to date.
pub fn open(path: &Path) -> rusqlite::Result<Connection> {
    let mut conn = Connection::open(path)?;
    setup(&mut conn)?;
    Ok(conn)
}

/// Creates or upgrades the tables, then makes sure Favorites and
/// Music → All exist. Safe to run every time the app starts.
pub fn setup(conn: &mut Connection) -> rusqlite::Result<()> {
    let version: i32 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;

    // Each step upgrades one version further, so a file from any older
    // version climbs all the way up, one step at a time.
    if version < 2 {
        if has_column(conn, "tags", "category")? {
            // An old version-1 file: upgrade it, keeping all its data.
            migrate_v1_to_v2(conn)?;
        } else {
            // A brand-new, empty file.
            create_tables(conn)?;
        }
    }
    if version < 3 {
        // Version 3 only ADDS tables, so nothing existing has to change.
        create_radio_tables(conn)?;
    }
    if version < 4 {
        // Also only ADDS a table.
        create_removed_table(conn)?;
    }
    if version < 5 {
        delete_old_auto_categories(conn)?;
    }
    if version < CURRENT_VERSION {
        conn.execute_batch(&format!("PRAGMA user_version = {CURRENT_VERSION};"))?;
    }

    // SQLite needs this switched on (every time it opens) for
    // ON DELETE CASCADE, used below, to work.
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    ensure_favorites(conn)?;
    ensure_all_tag(conn, MUSIC_ALL_CATEGORY)
}

/// Opens (or creates) sfx.db and brings it up to date.
pub fn open_sfx(path: &Path) -> rusqlite::Result<Connection> {
    let mut conn = Connection::open(path)?;
    setup_sfx(&mut conn)?;
    Ok(conn)
}

/// Creates or upgrades sfx.db's tables, then makes sure Favorites and
/// SFXs → All exist.
/// Safe to run every time the app starts.
pub fn setup_sfx(conn: &mut Connection) -> rusqlite::Result<()> {
    let version: i32 = conn.query_row("PRAGMA user_version", [], |row| row.get(0))?;
    if version < 1 {
        // A brand-new file: the same tables a music library uses.
        create_tables(conn)?;
    }
    if version < 2 {
        create_removed_table(conn)?;
    }
    if version < 3 {
        delete_old_auto_categories(conn)?;
    }
    // (Future upgrades go here: `if version < 4 { ... }`)
    if version < SFX_CURRENT_VERSION {
        conn.execute_batch(&format!("PRAGMA user_version = {SFX_CURRENT_VERSION};"))?;
    }
    conn.execute_batch("PRAGMA foreign_keys = ON;")?;
    ensure_favorites(conn)?;
    ensure_all_tag(conn, SFX_ALL_CATEGORY)
}

/// The current (version 2) layout. Also used for sfx.db.
fn create_tables(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS folders (
            id    INTEGER PRIMARY KEY,         -- unique number, assigned automatically
            path  TEXT NOT NULL UNIQUE         -- e.g. C:\\Users\\you\\Music
        );

        CREATE TABLE IF NOT EXISTS tracks (
            id         INTEGER PRIMARY KEY,
            -- Which library folder this file is in. NULL (empty) for a 'loose'
            -- file you dragged in from somewhere else.
            -- ON DELETE CASCADE: if the folder row is deleted, its tracks go too.
            folder_id  INTEGER REFERENCES folders(id) ON DELETE CASCADE,
            path       TEXT NOT NULL UNIQUE,
            title      TEXT NOT NULL,
            artist     TEXT,                   -- may be empty (NULL)
            album      TEXT,
            duration   REAL NOT NULL DEFAULT 0 -- length in seconds
        );

        CREATE TABLE IF NOT EXISTS categories (
            id       INTEGER PRIMARY KEY,
            -- COLLATE NOCASE: 'Mood' and 'mood' count as the same name.
            name     TEXT NOT NULL UNIQUE COLLATE NOCASE,
            builtin  INTEGER NOT NULL DEFAULT 0  -- 1 = made by the app, can't be renamed/deleted
        );

        CREATE TABLE IF NOT EXISTS tags (
            id           INTEGER PRIMARY KEY,
            category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
            name         TEXT NOT NULL COLLATE NOCASE,
            builtin      INTEGER NOT NULL DEFAULT 0,
            UNIQUE (category_id, name)         -- no two tags with the same name in one category
        );

        CREATE TABLE IF NOT EXISTS track_tags (
            track_id  INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
            tag_id    INTEGER NOT NULL REFERENCES tags(id)   ON DELETE CASCADE,
            PRIMARY KEY (track_id, tag_id)     -- a track can't have the same tag twice
        );
        ",
    )
}

/// The Radio page's tables (added in version 3).
fn create_radio_tables(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS radio_stations (
            id           INTEGER PRIMARY KEY,
            identity     TEXT NOT NULL UNIQUE,      -- 'id:1913' or 'url:https://...', so no duplicates
            station_id   INTEGER NOT NULL DEFAULT 0, -- iHeart's number (0 = not an iHeart station)
            name         TEXT NOT NULL,
            description  TEXT NOT NULL DEFAULT '',
            logo_url     TEXT,                      -- picture address, may be empty
            source_url   TEXT NOT NULL,             -- the link to look it up again
            sort_order   INTEGER NOT NULL DEFAULT 0 -- bigger = saved more recently = shown first
        );

        CREATE TABLE IF NOT EXISTS radio_history (
            id            INTEGER PRIMARY KEY,
            title         TEXT NOT NULL,
            artist        TEXT,
            artwork_url   TEXT,
            station_name  TEXT NOT NULL,
            played_at     INTEGER NOT NULL          -- seconds since 1970
        );
        ",
    )
}

/// Files removed from the app (added in library.db version 4 / sfx.db version 2).
/// Only the file's location is stored. The file itself is never touched.
fn create_removed_table(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS removed_files (
            path  TEXT PRIMARY KEY      -- e.g. C:\\Music\\song I don't want.mp3
        );
        ",
    )
}

/// Upgrades a version-1 file to version 2.
///
/// SQLite can't change a column's rules in place, so the standard recipe is:
/// make a new table, copy the rows over, drop the old one, rename the new one.
/// It all happens in one transaction: if anything fails, nothing changes.
fn migrate_v1_to_v2(conn: &mut Connection) -> rusqlite::Result<()> {
    // Foreign-key checks must be off while tables are being swapped.
    conn.execute_batch("PRAGMA foreign_keys = OFF;")?;
    let tx = conn.transaction()?;
    tx.execute_batch(
        "
        -- 1. Categories become their own table, made from the old text column.
        CREATE TABLE categories (
            id       INTEGER PRIMARY KEY,
            name     TEXT NOT NULL UNIQUE COLLATE NOCASE,
            builtin  INTEGER NOT NULL DEFAULT 0
        );
        INSERT OR IGNORE INTO categories (name) SELECT DISTINCT category FROM tags;

        -- 2. Tags now point at a category id instead of holding its name.
        --    Tag ids are kept, so track_tags still matches.
        CREATE TABLE tags_new (
            id           INTEGER PRIMARY KEY,
            category_id  INTEGER NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
            name         TEXT NOT NULL COLLATE NOCASE,
            builtin      INTEGER NOT NULL DEFAULT 0,
            UNIQUE (category_id, name)
        );
        INSERT OR IGNORE INTO tags_new (id, category_id, name)
            SELECT t.id, c.id, t.name FROM tags t JOIN categories c ON c.name = t.category;
        DROP TABLE tags;
        ALTER TABLE tags_new RENAME TO tags;

        -- 3. tracks.folder_id may now be empty (for loose files).
        CREATE TABLE tracks_new (
            id         INTEGER PRIMARY KEY,
            folder_id  INTEGER REFERENCES folders(id) ON DELETE CASCADE,
            path       TEXT NOT NULL UNIQUE,
            title      TEXT NOT NULL,
            artist     TEXT,
            album      TEXT,
            duration   REAL NOT NULL DEFAULT 0
        );
        INSERT INTO tracks_new SELECT id, folder_id, path, title, artist, album, duration FROM tracks;
        DROP TABLE tracks;
        ALTER TABLE tracks_new RENAME TO tracks;
        ",
    )?;
    tx.commit()?;
    conn.execute_batch("PRAGMA foreign_keys = ON;")
}

/// Makes sure the Favorites category and its hidden tag exist, marked built-in.
fn ensure_favorites(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute(
        "INSERT OR IGNORE INTO categories (name, builtin) VALUES (?1, 1)",
        [FAVORITES_CATEGORY],
    )?;
    // If an old library already had a normal 'favorites' category, adopt it.
    conn.execute("UPDATE categories SET builtin = 1 WHERE name = ?1", [FAVORITES_CATEGORY])?;
    conn.execute(
        "INSERT OR IGNORE INTO tags (category_id, name, builtin)
         SELECT id, ?2, 1 FROM categories WHERE name = ?1",
        [FAVORITES_CATEGORY, FAVORITE_TAG],
    )?;
    conn.execute(
        "UPDATE tags SET builtin = 1
         WHERE name = ?2 AND category_id = (SELECT id FROM categories WHERE name = ?1)",
        [FAVORITES_CATEGORY, FAVORITE_TAG],
    )?;
    Ok(())
}

/// Makes sure the built-in `category` (e.g. "SFXs") and its "All" tag exist,
/// and that EVERY file has that tag. Runs on every startup, so even a file
/// that somehow lost it gets it back.
fn ensure_all_tag(conn: &Connection, category: &str) -> rusqlite::Result<()> {
    conn.execute("INSERT OR IGNORE INTO categories (name, builtin) VALUES (?1, 1)", [category])?;
    // If you already had a normal category with this name, adopt it.
    conn.execute("UPDATE categories SET builtin = 1 WHERE name = ?1", [category])?;
    conn.execute(
        "INSERT OR IGNORE INTO tags (category_id, name, builtin)
         SELECT id, ?2, 1 FROM categories WHERE name = ?1",
        [category, ALL_TAG],
    )?;
    conn.execute(
        "UPDATE tags SET builtin = 1
         WHERE name = ?2 AND category_id = (SELECT id FROM categories WHERE name = ?1)",
        [category, ALL_TAG],
    )?;
    // Give it to every file that doesn't have it yet.
    conn.execute(
        "INSERT OR IGNORE INTO track_tags (track_id, tag_id)
         SELECT tracks.id, tags.id FROM tracks, tags
         JOIN categories ON categories.id = tags.category_id
         WHERE categories.name = ?1 AND tags.name = ?2",
        [category, ALL_TAG],
    )?;
    Ok(())
}

/// The one-time cleanup: deletes the artist/album/genre categories that
/// older versions filled in from files' metadata, with all their tags.
/// (Done step by step instead of relying on ON DELETE CASCADE, because
/// upgrades run before that's switched on.) Files are never touched.
fn delete_old_auto_categories(conn: &mut Connection) -> rusqlite::Result<()> {
    let tx = conn.transaction()?;
    for name in OLD_AUTO_CATEGORIES {
        // `name` was declared COLLATE NOCASE, so "Genre" matches too.
        tx.execute(
            "DELETE FROM track_tags WHERE tag_id IN
               (SELECT tags.id FROM tags JOIN categories ON categories.id = tags.category_id
                WHERE categories.name = ?1 AND categories.builtin = 0)",
            [name],
        )?;
        tx.execute(
            "DELETE FROM tags WHERE category_id IN (SELECT id FROM categories WHERE name = ?1 AND builtin = 0)",
            [name],
        )?;
        tx.execute("DELETE FROM categories WHERE name = ?1 AND builtin = 0", [name])?;
    }
    tx.commit()
}

/// Does `table` have a column called `column`?
fn has_column(conn: &Connection, table: &str, column: &str) -> rusqlite::Result<bool> {
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM pragma_table_info(?1) WHERE name = ?2",
        [table, column],
        |row| row.get(0),
    )?;
    Ok(count > 0)
}
