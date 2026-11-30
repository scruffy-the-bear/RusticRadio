// =====================================================================
//  radio.svelte.ts — the Radio page's state and actions
// =====================================================================
//
// The .svelte files in this folder only DRAW things. The thinking happens here:
//   * the one box at the top: search words → search, a link → play it
//   * playing stations through the shared player (src/lib/player)
//   * saved stations (add / remove)
//   * "now playing" song detection, and the song history list
//
// How song detection works, start to finish:
//   1. A station starts playing → we call api.watchStart(streamUrl).
//   2. Rust (radio/nowplaying.rs) quietly listens to the same stream
//      for song names, saves each new one to the history...
//   3. ...and sends a "radio-now-playing" event, which we catch in
//      onSongChanged() below to update the screen.
//   4. Radio stops, pauses, or music starts → api.watchStop().

import { listen } from "@tauri-apps/api/event";
import { confirm } from "@tauri-apps/plugin-dialog";
import * as api from "$lib/radio/api";
import type { ResolvedStation, SavedStation, SearchResult, SongInfo } from "$lib/radio/api";
import { player } from "$lib/player/player.svelte";

/** The player needs a unique id per item. Radio items start with "radio:". */
function playerId(station: { identity: string }): string {
  return `radio:${station.identity}`;
}

/** Does the text in the box look like a link (play it) rather than search words? */
export function looksLikeLink(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (/^\d+$/.test(t)) return true; // an iHeart station number
  if (t.includes("://") || t.toLowerCase().includes("iheart.com/")) return true;
  return !/\s/.test(t) && /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t); // like "example.com/stream"
}

class RadioPage {
  // ---- The box at the top ----
  query = $state("");

  // ---- Data ----
  stations = $state<SavedStation[]>([]);
  history = $state<SongInfo[]>([]);
  /** Search results, or null when not searching (then saved stations show instead). */
  results = $state<SearchResult[] | null>(null);
  resultsFor = $state(""); // what was searched, for the heading

  // ---- What's playing ----
  /** The station picked most recently (stays shown after Stop, so you can replay it). */
  current = $state<ResolvedStation | null>(null);
  /** The song the current station says it's playing, if it told us. */
  song = $state<SongInfo | null>(null);

  // ---- Page status ----
  busy = $state<string | null>(null); // e.g. "Searching…"
  message = $state<string | null>(null); // a short result or error
  private loaded = false;
  private watchingUrl: string | null = null; // which stream the song watcher is on

  /** Is the current station the thing in the player right now? */
  onAir = $derived(!!this.current && player.current?.id === playerId(this.current));

  /** Is the current station already in Saved stations? */
  currentIsSaved = $derived(!!this.current && this.stations.some((s) => s.identity === this.current?.identity));

  /** The player id that's on air, so lists can highlight the playing row. */
  playingIdentity = $derived(this.onAir ? this.current?.identity ?? null : null);

  constructor() {
    // $effect.root lets an $effect live outside a component, for the app's whole life.
    // This one switches song detection on and off to match the player.
    $effect.root(() => {
      $effect(() => {
        const listening = this.onAir && player.playing && this.current ? this.current : null;
        this.setWatcher(listening);
      });
    });
  }

  // =================================================================
  //  Loading
  // =================================================================

  /** Load saved stations + history, and start listening for song changes. Runs once. */
  async load(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      [this.stations, this.history] = await Promise.all([api.listStations(), api.listHistory()]);
      await listen<SongInfo>(api.NOW_PLAYING_EVENT, (event) => this.onSongChanged(event.payload));
    } catch (e) {
      this.message = `Couldn't load the radio: ${e}`;
      this.loaded = false; // try again next time the page opens
    }
  }

  // =================================================================
  //  Finding and playing stations
  // =================================================================

  /** The box's button / Enter key: play a link, or search for words. */
  async submit(): Promise<void> {
    const text = this.query.trim();
    if (!text) return;
    if (looksLikeLink(text)) await this.playText(text);
    else await this.search(text);
  }

  async search(text: string): Promise<void> {
    await this.run("Searching…", async () => {
      this.results = await api.search(text);
      this.resultsFor = text;
    });
  }

  /** Back from search results to Saved stations. */
  clearSearch(): void {
    this.results = null;
    this.query = "";
  }

  /** Paste button: put what's on the clipboard into the box (and play it if it's a link). */
  async paste(): Promise<void> {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        this.message = "There's nothing copied right now.";
        return;
      }
      this.query = text;
      if (looksLikeLink(text)) await this.playText(text);
    } catch {
      // Some systems don't let apps read the clipboard directly.
      this.message = "Click in the box and press Ctrl+V to paste.";
    }
  }

  playSaved(station: SavedStation): Promise<void> {
    return this.playText(station.sourceUrl);
  }

  playResult(result: SearchResult): Promise<void> {
    return this.playText(String(result.stationId));
  }

  /** Replay the current station (e.g. after Stop). */
  replay(): Promise<void> {
    return this.current ? this.playText(this.current.sourceUrl) : Promise.resolve();
  }

  /** Look up a link/number and start playing it. */
  async playText(text: string): Promise<void> {
    await this.run("Tuning in…", async () => {
      // Stations are looked up fresh each time, because stream addresses can change.
      const station = await api.resolve(text);
      this.current = station;
      this.song = null;
      player.playQueue(
        [
          {
            id: playerId(station),
            title: station.name,
            subtitle: station.description || "Live radio",
            url: station.streamUrl,
            live: true,
            artworkUrl: station.logoUrl,
          },
        ],
        0,
      );
    });
  }

  /** Pause/resume if this station is on air, otherwise start it again. */
  async togglePlay(): Promise<void> {
    if (this.onAir) player.toggle();
    else await this.replay();
  }

  stop(): void {
    if (this.onAir) player.stop();
  }

  // =================================================================
  //  Saved stations
  // =================================================================

  /** The Save button: save the current station, or (if saved) offer to remove it. */
  async toggleSaveCurrent(): Promise<void> {
    if (!this.current) return;
    const saved = this.stations.find((s) => s.identity === this.current?.identity);
    if (saved) return this.remove(saved);
    const station = this.current;
    await this.run("Saving…", async () => {
      this.stations = await api.saveStation(station);
      this.message = `Saved ${station.name}.`;
    });
  }

  /** Save a search result without playing it. */
  async saveResult(result: SearchResult): Promise<void> {
    await this.run("Saving…", async () => {
      const station = await api.resolve(String(result.stationId));
      this.stations = await api.saveStation(station);
      this.message = `Saved ${station.name}.`;
    });
  }

  isSaved(stationId: number): boolean {
    return this.stations.some((s) => s.stationId === stationId);
  }

  async remove(station: SavedStation): Promise<void> {
    const ok = await confirm(`Remove "${station.name}" from your saved stations?`, {
      title: "Remove station",
      kind: "warning",
      okLabel: "Remove",
      cancelLabel: "Cancel",
    });
    if (!ok) return;
    await this.run("Removing…", async () => {
      this.stations = await api.removeStation(station.id);
      this.message = `Removed ${station.name}.`;
    });
  }

  // =================================================================
  //  Song detection + history
  // =================================================================

  /** Rust told us a new song started. */
  private onSongChanged(song: SongInfo): void {
    // Add to the top of the list, unless Rust said it's the same song as the
    // newest one (same id, which happens after pausing and resuming).
    if (this.history[0]?.id !== song.id) {
      this.history.unshift(song);
      if (this.history.length > 500) this.history.length = 500;
    }

    // Ignore a late message from a station we've already switched away from.
    if (!this.onAir || song.stationName !== this.current?.name) return;
    this.song = song;

    // Show the song in the player bar too: song title, then "Artist · Station".
    const item = player.current;
    if (item) {
      item.title = song.title;
      item.subtitle = [song.artist, song.stationName].filter(Boolean).join(" · ");
      item.artworkUrl = song.artworkUrl ?? this.current?.logoUrl;
    }
  }

  /** Turn the Rust song watcher on (for this station) or off (null). */
  private setWatcher(station: ResolvedStation | null): void {
    const url = station?.streamUrl ?? null;
    if (url === this.watchingUrl) return; // already in the right state
    this.watchingUrl = url;
    const call = station ? api.watchStart(station.streamUrl, station.name) : api.watchStop();
    call.catch((e) => console.error("Song detection:", e));
  }

  async removeSong(song: SongInfo): Promise<void> {
    await this.run(null, async () => {
      await api.removeHistory(song.id);
      this.history = this.history.filter((s) => s.id !== song.id);
    });
  }

  async clearHistory(): Promise<void> {
    const ok = await confirm(`Clear all ${this.history.length} songs from the history?`, {
      title: "Clear song history",
      kind: "warning",
      okLabel: "Clear",
      cancelLabel: "Cancel",
    });
    if (!ok) return;
    await this.run("Clearing…", async () => {
      await api.clearHistory();
      this.history = [];
    });
  }

  // =================================================================
  //  Helpers
  // =================================================================

  /** Runs an action with a "busy" label, and turns errors into a message on screen. */
  private async run(label: string | null, action: () => Promise<void>): Promise<void> {
    this.busy = label;
    this.message = null;
    try {
      await action();
    } catch (e) {
      // Errors from Rust arrive as plain text, already written for people.
      this.message = String(e);
    } finally {
      this.busy = null;
    }
  }
}

// One shared instance: leaving the page and coming back keeps everything.
export const radio = new RadioPage();

/** "3:42 PM" for today, "Tue 3:42 PM" for this week, "Nov 3, 3:42 PM" for older. */
export function formatPlayedAt(seconds: number): string {
  const when = new Date(seconds * 1000);
  const now = new Date();
  const time = when.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  if (when.toDateString() === now.toDateString()) return time;
  const daysAgo = (now.getTime() - when.getTime()) / 86_400_000;
  if (daysAgo < 6) return `${when.toLocaleDateString([], { weekday: "short" })} ${time}`;
  return `${when.toLocaleDateString([], { month: "short", day: "numeric" })}, ${time}`;
}
