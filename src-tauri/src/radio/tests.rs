// =====================================================================
//  tests.rs — automatic checks for the radio code
// =====================================================================
//
// Run them with:   cargo test    (inside the src-tauri folder)
//
// None of these use the internet. Where the real code would download a
// web page, the tests hand in a `fetch` function that returns made-up text.

use super::library;
use super::models::{ResolvedStation, SongInfo};
use super::nowplaying::parse_stream_title;
use super::resolver::{first_playlist_entry, parse_live_station_id, parse_search_results, resolve_station};
use crate::database;
use rusqlite::Connection;

fn test_db() -> Connection {
    let mut conn = Connection::open_in_memory().unwrap();
    database::setup(&mut conn).unwrap();
    conn
}

/// A cut-down copy of what iHeart's API really answers for station 1913.
const TWISTER_JSON: &str = r#"{"hits":[{"id":1913,"name":"101.9 The Twister",
  "description":"Oklahoma City's #1 for New Country","logo":"https://i.iheart.com/logo.png",
  "streams":{"hls_stream":"http://x/hls.m3u8","secure_shoutcast_stream":"https://stream.revma.ihrhls.com/zc1913"}}]}"#;

fn station(id: i64, name: &str) -> ResolvedStation {
    ResolvedStation {
        station_id: id,
        name: name.into(),
        description: String::new(),
        logo_url: None,
        stream_url: "https://s".into(),
        stream_kind: "x".into(),
        source_url: format!("https://www.iheart.com/live/{id}"),
        identity: String::new(),
    }
}

// ---- Reading links ----

#[test]
fn station_numbers_are_found_in_links() {
    assert_eq!(parse_live_station_id("https://www.iheart.com/live/1019-the-twister-1913"), Some(1913));
    assert_eq!(parse_live_station_id("iheart.com/live/933-jake-fm-7055/?autoplay=true"), Some(7055));
    assert_eq!(parse_live_station_id("  1913 "), Some(1913));
    assert_eq!(parse_live_station_id("https://example.com/stream.mp3"), None);
    assert_eq!(parse_live_station_id("country music"), None);
}

#[test]
fn an_iheart_link_resolves_to_its_best_stream() {
    let fetch = |url: &str| {
        assert!(url.ends_with("/liveStations/1913"), "asked iHeart about the right station");
        Ok(TWISTER_JSON.to_string())
    };
    let s = resolve_station("https://www.iheart.com/live/1019-the-twister-1913", fetch).unwrap();
    assert_eq!(s.name, "101.9 The Twister");
    assert_eq!(s.stream_url, "https://stream.revma.ihrhls.com/zc1913", "shoutcast is preferred over HLS");
    assert_eq!(s.logo_url.as_deref(), Some("https://i.iheart.com/logo.png"));
    assert_eq!(s.identity, "id:1913");
}

#[test]
fn playlist_links_are_opened_to_find_the_real_stream() {
    assert_eq!(first_playlist_entry("[playlist]\nFile1=http://a/stream\nTitle1=x").as_deref(), Some("http://a/stream"));
    assert_eq!(first_playlist_entry("#EXTM3U\n#EXTINF:-1,x\nhttps://b/live\n").as_deref(), Some("https://b/live"));

    let fetch = |_: &str| Ok("[playlist]\nFile1=http://real/stream\n".to_string());
    let s = resolve_station("http://radio.example.com/listen.pls", fetch).unwrap();
    assert_eq!(s.stream_url, "http://real/stream");
    assert_eq!(s.station_id, 0);
}

#[test]
fn nonsense_gives_a_friendly_error() {
    let no_internet = |_: &str| -> Result<String, String> { panic!("shouldn't download anything") };
    assert!(resolve_station("", no_internet).is_err());
    assert!(resolve_station("hello there", no_internet).unwrap_err().contains("station link"));
}

#[test]
fn search_results_are_read_from_iheart_answers() {
    let payload = serde_json::json!({"results":{"stations":[
        {"id":8625,"name":"iHeartCountry Favorites","description":"90s to Now","imageUrl":"https://i/x","genre":"Country"},
        {"name":"no id, skipped"}
    ]}});
    let results = parse_search_results(&payload);
    assert_eq!(results.len(), 1);
    assert_eq!(results[0].station_id, 8625);
    assert_eq!(results[0].genre, "Country");
}

// ---- Song detection ----

#[test]
fn iheart_song_info_is_read_from_the_stream() {
    let raw = r#"StreamTitle='title="I'm From The Country",artist="TRACY BYRD",url="song_spot="F" amgArtworkURL="https://i.iheart.com/art.jpg" length="00:03:28"';"#;
    let (title, artist, art) = parse_stream_title(raw).unwrap();
    assert_eq!(title, "I'm From The Country");
    assert_eq!(artist.as_deref(), Some("Tracy Byrd"), "ALL CAPS names are tidied");
    assert_eq!(art.as_deref(), Some("https://i.iheart.com/art.jpg"));
}

#[test]
fn iheart_second_style_song_info_is_read_from_the_stream() {
    // Copied from the real Twister stream.
    let raw = r#"StreamTitle='Shaboozey - text="Good News" song_spot="M" spotInstanceId="-1" length="00:03:18" amgArtworkURL="https://i.iheart.com/v3/catalog/track/326208945" spEventID="33de" ';"#;
    let (title, artist, art) = parse_stream_title(raw).unwrap();
    assert_eq!(title, "Good News");
    assert_eq!(artist.as_deref(), Some("Shaboozey"));
    assert_eq!(art.as_deref(), Some("https://i.iheart.com/v3/catalog/track/326208945"));
}

#[test]
fn ordinary_song_info_is_read_from_the_stream() {
    let (title, artist, _) = parse_stream_title("StreamTitle='AC/DC - Back In Black';StreamUrl='';").unwrap();
    assert_eq!((title.as_str(), artist.as_deref()), ("Back In Black", Some("AC/DC")));
    assert_eq!(parse_stream_title("StreamTitle='';"), None, "empty = no song (e.g. an ad break)");
    assert_eq!(parse_stream_title(r#"StreamTitle='title="",artist="X"';"#), None);
}

// ---- Database ----

#[test]
fn saving_a_station_twice_moves_it_to_the_top_without_duplicates() {
    let conn = test_db();
    library::save_station(&conn, &station(1, "One")).unwrap();
    library::save_station(&conn, &station(2, "Two")).unwrap();
    let names = |c: &Connection| library::list_stations(c).unwrap().into_iter().map(|s| s.name).collect::<Vec<_>>();
    assert_eq!(names(&conn), ["Two", "One"]);

    library::save_station(&conn, &station(1, "One (renamed)")).unwrap();
    assert_eq!(names(&conn), ["One (renamed)", "Two"]);

    let first = library::list_stations(&conn).unwrap()[0].id;
    library::remove_station(&conn, first).unwrap();
    assert_eq!(names(&conn), ["Two"]);
}

#[test]
fn song_history_keeps_the_newest_songs() {
    let conn = test_db();
    let song = |n: i64| SongInfo {
        id: 0,
        title: format!("Song {n}"),
        artist: None,
        artwork_url: None,
        station_name: "S".into(),
        played_at: n,
    };
    for n in 0..(library::HISTORY_LIMIT + 5) {
        library::add_history(&conn, &song(n)).unwrap();
    }
    // The same song again (e.g. after pause + resume) isn't added twice.
    let again = library::add_history(&conn, &song(library::HISTORY_LIMIT + 4)).unwrap();
    assert_eq!(again, library::list_history(&conn).unwrap()[0].id);
    let history = library::list_history(&conn).unwrap();
    assert_eq!(history.len() as i64, library::HISTORY_LIMIT);
    assert_eq!(history[0].title, format!("Song {}", library::HISTORY_LIMIT + 4), "newest first");

    library::clear_history(&conn).unwrap();
    assert!(library::list_history(&conn).unwrap().is_empty());
}

#[test]
fn version_2_libraries_gain_radio_tables_and_keep_their_music() {
    // (Upgrades climb all the way to the newest version, so this checks for 5.)
    // A database exactly as version 2 of the app left it, with one song in it.
    let mut conn = Connection::open_in_memory().unwrap();
    database::setup(&mut conn).unwrap();
    conn.execute_batch(
        "DROP TABLE radio_stations; DROP TABLE radio_history; PRAGMA user_version = 2;
         INSERT INTO tracks (path, title) VALUES ('C:\\a.mp3', 'Kept');",
    )
    .unwrap();

    database::setup(&mut conn).unwrap();

    let version: i32 = conn.query_row("PRAGMA user_version", [], |r| r.get(0)).unwrap();
    assert_eq!(version, 5);
    let title: String = conn.query_row("SELECT title FROM tracks", [], |r| r.get(0)).unwrap();
    assert_eq!(title, "Kept");
    library::save_station(&conn, &station(5, "Works")).unwrap();
    assert_eq!(library::list_stations(&conn).unwrap().len(), 1);
}

// ---- Real internet (skipped normally) ----
// Run with:  cargo test -- --ignored

#[test]
#[ignore]
fn live_check_the_twister_resolves_and_reports_a_song() {
    use super::nowplaying::read_messages;
    use super::resolver::{fetch_text, search_stations};
    use std::sync::atomic::{AtomicBool, Ordering};

    let station = resolve_station("https://www.iheart.com/live/1019-the-twister-1913", fetch_text).unwrap();
    assert!(!search_stations("country", fetch_text).unwrap().is_empty());

    let stop = AtomicBool::new(false);
    let mut seen = None;
    read_messages(&station.stream_url, &stop, |raw| {
        seen = Some(raw.to_string());
        stop.store(true, Ordering::Relaxed);
    })
    .unwrap();
    println!("station: {station:?}\nmessage: {seen:?}");
    assert!(seen.is_some(), "the stream sent song info");
}
