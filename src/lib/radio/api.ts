// =====================================================================
//  api.ts — the bridge from Svelte to the Rust radio code
// =====================================================================
//
// Typed wrappers around invoke(), like src/lib/music/api.ts.
// The Rust side is in src-tauri/src/radio/commands.rs.

import { invoke } from "@tauri-apps/api/core";

// ---- Types: these mirror the structs in src-tauri/src/radio/models.rs ----

/** A station that's been looked up and is ready to play. */
export interface ResolvedStation {
  stationId: number; // iHeart's number, or 0 for a plain stream link
  name: string;
  description: string;
  logoUrl: string | null;
  streamUrl: string; // the actual audio address
  streamKind: string;
  sourceUrl: string; // the link we save, to look it up again later
  identity: string; // same for the same station every time, e.g. "id:1913"
}

/** A station in the Saved stations list. */
export interface SavedStation {
  id: number;
  stationId: number;
  name: string;
  description: string;
  logoUrl: string | null;
  sourceUrl: string;
  identity: string;
}

/** One search result from iHeartRadio. */
export interface SearchResult {
  stationId: number;
  name: string;
  description: string;
  logoUrl: string | null;
  genre: string;
}

/** A song the radio played. */
export interface SongInfo {
  id: number;
  title: string;
  artist: string | null;
  artworkUrl: string | null;
  stationName: string;
  playedAt: number; // seconds since 1970
}

/** The event Rust sends whenever the song changes (see nowplaying.rs). */
export const NOW_PLAYING_EVENT = "radio-now-playing";

// ---- Finding stations ----

/** A pasted link, or an iHeart station number as text. */
export const resolve = (text: string) => invoke<ResolvedStation>("radio_resolve", { text });
export const search = (query: string) => invoke<SearchResult[]>("radio_search", { query });

// ---- Saved stations (each returns the updated list) ----

export const listStations = () => invoke<SavedStation[]>("radio_list_stations");
export const saveStation = (station: ResolvedStation) => invoke<SavedStation[]>("radio_save_station", { station });
export const removeStation = (id: number) => invoke<SavedStation[]>("radio_remove_station", { id });

// ---- Song detection + history ----

export const watchStart = (streamUrl: string, stationName: string) =>
  invoke<void>("radio_watch_start", { streamUrl, stationName });
export const watchStop = () => invoke<void>("radio_watch_stop");
export const listHistory = () => invoke<SongInfo[]>("radio_list_history");
export const removeHistory = (id: number) => invoke<void>("radio_remove_history", { id });
export const clearHistory = () => invoke<void>("radio_clear_history");
