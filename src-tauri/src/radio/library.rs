// =====================================================================
//  library.rs — saved stations and song history, stored in the database
// =====================================================================
//
// Plain functions that take the database connection, so the tests can run
// them against a throwaway in-memory database.
//
// Tables (made in database.rs):
//   radio_stations  the "Saved stations" list. Each row has an `identity`
//                   (see models::identity_of) that must be unique, so saving
//                   the same station twice updates it instead of duplicating.
//                   `sort_order` puts the most recently saved one at the top.
//   radio_history   every song heard on the radio, newest last.

use super::models::{identity_of, ResolvedStation, SavedStation, SongInfo};
use rusqlite::{params, Connection};

/// How many songs the history keeps before forgetting the oldest.
pub const HISTORY_LIMIT: i64 = 500;

// ---- Saved stations ----

/// All saved stations, newest first.
pub fn list_stations(conn: &Connection) -> rusqlite::Result<Vec<SavedStation>> {
    let mut stmt = conn.prepare(
        "SELECT id, station_id, name, description, logo_url, source_url, identity
         FROM radio_stations ORDER BY sort_order DESC, id DESC",
    )?;
    // query_map runs the query and turns each row into a SavedStation.
    let rows = stmt.query_map([], |row| {
        Ok(SavedStation {
            id: row.get(0)?,
            station_id: row.get(1)?,
            name: row.get(2)?,
            description: row.get(3)?,
            logo_url: row.get(4)?,
            source_url: row.get(5)?,
            identity: row.get(6)?,
        })
    })?;
    rows.collect()
}

/// Saves a station (or refreshes it if it's already saved) and moves it to the top.
pub fn save_station(conn: &Connection, station: &ResolvedStation) -> rusqlite::Result<()> {
    // Recalculate the identity here rather than trusting what Svelte sent.
    let identity = identity_of(station.station_id, &station.source_url);
    conn.execute(
        // "ON CONFLICT ... DO UPDATE" = if a row with this identity exists, update it instead.
        "INSERT INTO radio_stations (identity, station_id, name, description, logo_url, source_url, sort_order)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM radio_stations))
         ON CONFLICT (identity) DO UPDATE SET
             name = excluded.name,
             description = excluded.description,
             logo_url = excluded.logo_url,
             source_url = excluded.source_url,
             sort_order = excluded.sort_order",
        params![identity, station.station_id, station.name, station.description, station.logo_url, station.source_url],
    )?;
    Ok(())
}

/// Removes a station from the saved list.
pub fn remove_station(conn: &Connection, id: i64) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM radio_stations WHERE id = ?1", [id])?;
    Ok(())
}

// ---- Song history ----

/// Adds a song to the history and returns its new row number.
/// Also trims the history so it never grows past HISTORY_LIMIT songs.
pub fn add_history(conn: &Connection, song: &SongInfo) -> rusqlite::Result<i64> {
    // Pausing and resuming reconnects to the station, which announces the
    // same song again. If it's the same as the newest entry, keep that one.
    let newest: Option<(i64, String, Option<String>, String)> = conn
        .query_row(
            "SELECT id, title, artist, station_name FROM radio_history ORDER BY id DESC LIMIT 1",
            [],
            |row| Ok((row.get(0)?, row.get(1)?, row.get(2)?, row.get(3)?)),
        )
        .ok(); // .ok() turns "no rows" into None
    if let Some((id, title, artist, station)) = newest {
        if title == song.title && artist == song.artist && station == song.station_name {
            return Ok(id);
        }
    }

    conn.execute(
        "INSERT INTO radio_history (title, artist, artwork_url, station_name, played_at)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![song.title, song.artist, song.artwork_url, song.station_name, song.played_at],
    )?;
    let id = conn.last_insert_rowid();
    // Delete everything except the newest HISTORY_LIMIT rows.
    conn.execute(
        "DELETE FROM radio_history WHERE id NOT IN (SELECT id FROM radio_history ORDER BY id DESC LIMIT ?1)",
        [HISTORY_LIMIT],
    )?;
    Ok(id)
}

/// The song history, newest first.
pub fn list_history(conn: &Connection) -> rusqlite::Result<Vec<SongInfo>> {
    let mut stmt = conn.prepare(
        "SELECT id, title, artist, artwork_url, station_name, played_at FROM radio_history ORDER BY id DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(SongInfo {
            id: row.get(0)?,
            title: row.get(1)?,
            artist: row.get(2)?,
            artwork_url: row.get(3)?,
            station_name: row.get(4)?,
            played_at: row.get(5)?,
        })
    })?;
    rows.collect()
}

/// Removes one song from the history.
pub fn remove_history(conn: &Connection, id: i64) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM radio_history WHERE id = ?1", [id])?;
    Ok(())
}

/// Empties the song history.
pub fn clear_history(conn: &Connection) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM radio_history", [])?;
    Ok(())
}
