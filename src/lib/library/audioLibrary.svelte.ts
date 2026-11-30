// =====================================================================
//  audioLibrary.svelte.ts — the state and actions of an audio library page
// =====================================================================
//
// The Music page and the Sound Effects page work the same way, so they
// share this one class. Each page makes its OWN copy ("instance") with
// its own settings (see LibraryConfig below):
//
//   src/routes/music/library.svelte.ts  → new AudioLibrary({ kind: "music", ... })
//   src/routes/sfx/sfxLibrary.svelte.ts → new AudioLibrary({ kind: "sfx", ... })
//
// This class does all the "thinking":
//   * holding the tracks/categories/tags loaded from Rust
//   * search + tag filters → which tracks are visible
//   * selecting tracks (click, Ctrl+click, Shift+click)
//   * favorites, tagging, creating/renaming/deleting categories and tags
//   * importing files dragged in from File Explorer
//   * starting playback
//
// (Each "track" is one audio file: a song on the Music page, a sound
// on the Sound Effects page.)
//
// Pattern you'll see a lot:
//   $state(...)    a value that, when changed, updates the screen
//   $derived(...)  a value calculated from others; recalculates by itself

import { SvelteSet } from "svelte/reactivity";
import { convertFileSrc } from "@tauri-apps/api/core";
import { open, confirm } from "@tauri-apps/plugin-dialog";
import type { Category, Folder, LibraryApi, LibraryKind, Tag, Track } from "./api";
import { player, type FavoriteControl, type PlayerItem } from "$lib/player/player.svelte";

/** The settings that make one library different from the other. */
export interface LibraryConfig {
  /** Which Rust commands to use, and the start of the player ids ("music:12"). */
  kind: LibraryKind;
  /** The typed command functions (musicApi or sfxApi). */
  api: LibraryApi;
  /** What one file is called on screen: "song" or "sound". */
  noun: string;
  /** Title of the "choose a folder" window. */
  folderDialogTitle: string;
  /** Categories shown first in the tag panel (after the built-in ones), in this order. Others follow A→Z. */
  mainCategories: string[];
  /**
   * true  → playing a track queues up the rest of the visible list after it (music)
   * false → play just that one file (sound effects: you're previewing, not listening)
   */
  playThrough: boolean;
  /** Sort by title A→Z instead of Rust's artist → album → title order. */
  sortByTitle: boolean;
  /** Can files be dragged out of the window into other apps? */
  canDragOut: boolean;
  /** Should the Equalizer change how these files sound? (Not for sound effects.) */
  useEqualizer: boolean;
}

export class AudioLibrary {
  /** This library's settings. `readonly` = set once, never changed. */
  readonly config: LibraryConfig;

  constructor(config: LibraryConfig) {
    this.config = config;
  }

  // ---- Data from Rust ----
  tracks = $state<Track[]>([]);
  categories = $state<Category[]>([]);
  tags = $state<Tag[]>([]);
  folders = $state<Folder[]>([]);
  /** How many files were removed from the app (shown in the Folders menu, to bring them back). */
  removedCount = $state(0);
  /** The hidden "Favorite" tag (the ♥). */
  favoriteTagId = $state<number | null>(null);
  /**
   * The built-in "All" tag (inside "Music" or "SFXs") that EVERY file has.
   * It's never shown in a file's own tag list, since every file has it.
   */
  allTagId = $state<number | null>(null);

  // ---- Page status ----
  loaded = $state(false); // has the first load finished?
  busy = $state<string | null>(null); // e.g. "Scanning..." while working
  message = $state<string | null>(null); // a short result or error to show

  // ---- Filters ----
  search = $state("");
  activeTagIds = new SvelteSet<number>(); // tags clicked in the tag panel

  // ---- Selection ----
  // SvelteSet is a Set (a list with no duplicates) that updates the screen when changed.
  selectedIds = new SvelteSet<number>();
  private anchorId: number | null = null; // where a Shift+click range starts

  // =================================================================
  //  Derived values
  // =================================================================

  /** Quick lookups by id. */
  tagsById = $derived(new Map(this.tags.map((t) => [t.id, t])));
  categoriesById = $derived(new Map(this.categories.map((c) => [c.id, c])));

  /** The built-in Favorites category (it holds just the hidden Favorite tag). */
  favoritesCategory = $derived.by(() => {
    const tag = this.favoriteTagId !== null ? this.tagsById.get(this.favoriteTagId) : undefined;
    return tag ? (this.categoriesById.get(tag.categoryId) ?? null) : null;
  });

  /** How many tracks have each tag. */
  tagCounts = $derived.by(() => {
    const counts = new Map<number, number>();
    for (const track of this.tracks) {
      for (const id of track.tagIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return counts;
  });

  /**
   * Every category except Favorites (which has its own ♥ row), with its
   * tags, for the tag panel. The built-in "Music"/"SFXs" comes first.
   * Includes empty categories, so a brand-new one shows up straight away.
   */
  tagGroups = $derived.by(() => {
    const main = this.config.mainCategories;
    const rank = (c: Category) => {
      if (c.builtin) return -1; // built-in first
      const i = main.indexOf(c.name.toLowerCase());
      return i === -1 ? main.length : i;
    };
    return this.categories
      .filter((c) => c.id !== this.favoritesCategory?.id)
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
      .map((category) => ({
        category,
        tags: this.tags
          .filter((t) => t.categoryId === category.id)
          .sort((a, b) => a.name.localeCompare(b.name)),
      }));
  });

  /**
   * The tracks that match the search box and the tag filters.
   *
   * How tag filters combine:
   *   * Tags in the SAME category are OR'd:  genre Rock + genre Metal → either one
   *   * DIFFERENT categories are AND'd:      genre Rock + mood chill  → must be both
   * That's how most shops' filters work, and it's usually what you mean.
   */
  visibleTracks = $derived.by(() => {
    // Group the active filter tags by category.
    const filtersByCategory = new Map<number, number[]>();
    for (const id of this.activeTagIds) {
      const tag = this.tagsById.get(id);
      if (!tag) continue;
      if (!filtersByCategory.has(tag.categoryId)) filtersByCategory.set(tag.categoryId, []);
      filtersByCategory.get(tag.categoryId)!.push(id);
    }

    const query = this.search.trim().toLowerCase();

    return this.tracks.filter((track) => {
      // Every category group must have at least one match.
      for (const ids of filtersByCategory.values()) {
        if (!ids.some((id) => track.tagIds.includes(id))) return false;
      }
      if (!query) return true;
      // Search title, artist, album, and tag names.
      const tagNames = track.tagIds.map((id) => this.tagsById.get(id)?.name ?? "");
      const text = [track.title, track.artist ?? "", track.album ?? "", ...tagNames].join(" ").toLowerCase();
      return text.includes(query);
    });
  });

  /** Selected tracks, in the order they're listed. */
  selectedTracks = $derived(this.tracks.filter((t) => this.selectedIds.has(t.id)));

  /**
   * Tags on the selected tracks, with how many have each. Skips the built-in
   * ones: Favorite (the ♥ shows it) and All (every file has it).
   */
  selectionTags = $derived.by(() => {
    const counts = new Map<number, number>();
    for (const track of this.selectedTracks) {
      for (const id of track.tagIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, count]) => ({ tag: this.tagsById.get(id)!, count }))
      .filter((x) => x.tag && !x.tag.builtin)
      .sort((a, b) => this.tagLabel(a.tag).localeCompare(this.tagLabel(b.tag)));
  });

  // =================================================================
  //  Small helpers
  // =================================================================

  /** A tag's name for messages: "Favorite" for the ♥ tag, otherwise its own name. */
  tagName(tag: Tag): string {
    return tag.id === this.favoriteTagId ? "Favorite" : tag.name;
  }

  /** "mood: Calm" */
  tagLabel(tag: Tag): string {
    return `${this.categoriesById.get(tag.categoryId)?.name ?? "?"}: ${tag.name}`;
  }

  isFavorite(track: Track): boolean {
    return this.favoriteTagId !== null && track.tagIds.includes(this.favoriteTagId);
  }

  /** count(3) → "3 songs" (or "3 sounds" on the Sound Effects page). */
  count(n: number, prefix = ""): string {
    return plural(n, prefix ? `${prefix} ${this.config.noun}` : this.config.noun);
  }

  /** The id this track has inside the shared player, e.g. "sfx:12". */
  playerId(track: Track): string {
    return `${this.config.kind}:${track.id}`;
  }

  // =================================================================
  //  Loading
  // =================================================================

  /** Reload everything from Rust. */
  async refresh(): Promise<void> {
    try {
      const { api } = this.config;
      const [lib, folders] = await Promise.all([api.getLibrary(), api.listFolders()]);
      this.tracks = this.config.sortByTitle
        ? lib.tracks.sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
        : lib.tracks;
      this.categories = lib.categories;
      this.tags = lib.tags;
      this.removedCount = lib.removedCount;
      this.favoriteTagId = lib.favoriteTagId;
      this.allTagId = lib.allTagId;
      this.folders = folders;
      // Forget filters/selection pointing at things that no longer exist.
      for (const id of this.activeTagIds) if (!this.tagsById.has(id)) this.activeTagIds.delete(id);
      const trackIds = new Set(this.tracks.map((t) => t.id));
      for (const id of this.selectedIds) if (!trackIds.has(id)) this.selectedIds.delete(id);
    } catch (err) {
      this.message = `Couldn't load the library: ${err}`;
    }
    this.loaded = true;
  }

  /**
   * Runs a job while showing `label`, then refreshes.
   * Used by every action below so they all handle errors the same way.
   */
  private async run(label: string, job: () => Promise<string | void>): Promise<void> {
    this.busy = label;
    this.message = null;
    try {
      const result = await job();
      if (result) this.message = result;
      await this.refresh();
    } catch (err) {
      this.message = String(err); // e.g. "There's already a category called ..."
    }
    this.busy = null;
  }

  // =================================================================
  //  Folders & importing
  // =================================================================

  /** Opens a "choose folder" window, then adds and scans that folder. */
  async pickAndAddFolder(): Promise<void> {
    const path = await open({ directory: true, title: this.config.folderDialogTitle });
    if (typeof path !== "string") return; // cancelled
    await this.run("Scanning folder…", async () => {
      const report = await this.config.api.addFolder(path);
      return `Added ${this.count(report.added)}.`;
    });
  }

  async removeFolder(folder: Folder): Promise<void> {
    await this.run("Removing folder…", () => this.config.api.removeFolder(folder.id));
  }

  async rescan(): Promise<void> {
    await this.run("Rescanning…", async () => {
      const r = await this.config.api.rescan();
      return `Rescan done: ${r.added} added, ${r.removed} removed.`;
    });
  }

  /** Files/folders dropped from File Explorer, optionally onto a tag. */
  async importPaths(paths: string[], tagId: number | null): Promise<void> {
    await this.run("Adding files…", async () => {
      const r = await this.config.api.importPaths(paths, tagId);
      const tag = tagId !== null ? this.tagsById.get(tagId) : undefined;
      if (tag && tag.id !== this.allTagId) return `Tagged ${this.count(r.tagged)} "${this.tagName(tag)}" (${r.added} new).`;
      return `Added ${this.count(r.added)}.`;
    });
  }

  /**
   * Remove the selected files from the app (right-click → Remove, or the
   * Delete key). Asks first. The files on your computer are NEVER deleted.
   */
  async removeSelection(): Promise<void> {
    const ids = [...this.selectedIds];
    if (!ids.length) return;
    const what = ids.length === 1 ? `"${this.selectedTracks[0]?.title}"` : this.count(ids.length);
    const ok = await confirm(
      `Remove ${what} from Rustic Radio?\n\nThe ${ids.length === 1 ? "file stays" : "files stay"} on your computer. ` +
        `You can bring removed ${this.config.noun}s back from the Folders menu.`,
      { title: "Remove from app", kind: "warning", okLabel: "Remove", cancelLabel: "Cancel" },
    );
    if (!ok) return;
    await this.run("Removing…", async () => {
      const n = await this.config.api.removeTracks(ids);
      this.clearSelection();
      return `Removed ${this.count(n)} from the app.`;
    });
  }

  /** Bring back every file you removed from the app. */
  async restoreRemoved(): Promise<void> {
    const n = this.removedCount;
    const ok = await confirm(
      `Bring back ${this.count(n, "removed")}?\n\nThey'll show up again with their artist/album/genre tags. Tags you added yourself aren't remembered.`,
      { title: "Bring back removed", okLabel: "Bring back", cancelLabel: "Cancel" },
    );
    if (!ok) return;
    await this.run("Bringing them back…", async () => {
      const r = await this.config.api.restoreRemoved();
      return `Brought back ${this.count(r.added)}.`;
    });
  }

  // =================================================================
  //  Filters
  // =================================================================

  /**
   * Clicking a tag in the tag panel turns its filter on or off.
   * "All" is special, a quick way back to everything:
   *   * turning "All" on  → every other tag filter switches off
   *   * turning any other tag on → "All" switches off
   */
  toggleFilter(tagId: number): void {
    if (this.activeTagIds.has(tagId)) {
      this.activeTagIds.delete(tagId);
      return;
    }
    if (tagId === this.allTagId) {
      this.activeTagIds.clear();
    } else if (this.allTagId !== null) {
      this.activeTagIds.delete(this.allTagId);
    }
    this.activeTagIds.add(tagId);
  }

  /** Show only tracks with this tag (replaces other filters). */
  filterOnly(tagId: number): void {
    this.activeTagIds.clear();
    this.activeTagIds.add(tagId);
  }

  /** Clear the tag filters and search for `text` instead (e.g. an artist's name). */
  searchFor(text: string): void {
    this.activeTagIds.clear();
    this.search = text;
  }

  clearFilters(): void {
    this.activeTagIds.clear();
    this.search = "";
  }

  // =================================================================
  //  Selection
  // =================================================================

  /**
   * What clicking a track does:
   *   click        → select only this track
   *   Ctrl+click   → add/remove this track from the selection
   *   Shift+click  → select everything between the last click and this one
   */
  clickTrack(trackId: number, event: MouseEvent): void {
    if (event.shiftKey && this.anchorId !== null) {
      const list = this.visibleTracks;
      const from = list.findIndex((t) => t.id === this.anchorId);
      const to = list.findIndex((t) => t.id === trackId);
      if (from !== -1 && to !== -1) {
        const [start, end] = from < to ? [from, to] : [to, from];
        this.selectedIds.clear();
        for (const t of list.slice(start, end + 1)) this.selectedIds.add(t.id);
        return; // keep the same anchor so you can adjust the range
      }
    }

    if (event.ctrlKey || event.metaKey) {
      if (this.selectedIds.has(trackId)) this.selectedIds.delete(trackId);
      else this.selectedIds.add(trackId);
    } else {
      this.selectedIds.clear();
      this.selectedIds.add(trackId);
    }
    this.anchorId = trackId;
  }

  /**
   * Right-clicking (or starting to drag) works like Windows Explorer:
   *   * on a selected track → act on the whole selection
   *   * on an unselected track → select just that one first
   */
  selectIfNotSelected(trackId: number): void {
    if (this.selectedIds.has(trackId)) return;
    this.selectedIds.clear();
    this.selectedIds.add(trackId);
    this.anchorId = trackId;
  }

  selectAllVisible(): void {
    for (const t of this.visibleTracks) this.selectedIds.add(t.id);
  }

  /** Select every track (in the whole library) that has this tag. */
  selectAllWithTag(tagId: number): void {
    this.selectedIds.clear();
    for (const t of this.tracks) if (t.tagIds.includes(tagId)) this.selectedIds.add(t.id);
  }

  clearSelection(): void {
    this.selectedIds.clear();
    this.anchorId = null;
  }

  // =================================================================
  //  Tagging
  // =================================================================

  /** Give a tag to some tracks (used by drag & drop and the right-click menu). */
  async tagTracks(trackIds: number[], tagId: number): Promise<void> {
    if (!trackIds.length || tagId === this.allTagId) return; // everything already has All
    const tag = this.tagsById.get(tagId);
    await this.run("Tagging…", async () => {
      await this.config.api.tagTracks(trackIds, tagId);
      if (tag) return `Tagged ${this.count(trackIds.length)} "${this.tagName(tag)}".`;
    });
  }

  async untagSelection(tagId: number): Promise<void> {
    const ids = [...this.selectedIds];
    if (ids.length) await this.run("Removing tag…", () => this.config.api.untagTracks(ids, tagId));
  }

  /**
   * The ♥ button. Updates the screen instantly ("optimistic update"),
   * then tells Rust. If Rust fails, reload to show the true state.
   */
  async toggleFavorite(track: Track): Promise<void> {
    const favId = this.favoriteTagId;
    if (favId === null) return;
    const wasFavorite = this.isFavorite(track);
    track.tagIds = wasFavorite ? track.tagIds.filter((id) => id !== favId) : [...track.tagIds, favId];
    try {
      if (wasFavorite) await this.config.api.untagTracks([track.id], favId);
      else await this.config.api.tagTracks([track.id], favId);
    } catch (err) {
      this.message = String(err);
      await this.refresh();
    }
  }

  /** Favorite or un-favorite every selected track. */
  async setSelectionFavorite(favorite: boolean): Promise<void> {
    const favId = this.favoriteTagId;
    const ids = [...this.selectedIds];
    if (favId === null || !ids.length) return;
    const { api } = this.config;
    await this.run("Updating favorites…", () => (favorite ? api.tagTracks(ids, favId) : api.untagTracks(ids, favId)));
  }

  // =================================================================
  //  Creating, renaming and deleting categories and tags
  // =================================================================

  async createCategory(name: string): Promise<void> {
    await this.run("Creating category…", async () => {
      await this.config.api.createCategory(name);
    });
  }

  async renameCategory(category: Category, name: string): Promise<void> {
    if (name.trim() === category.name) return; // nothing changed
    await this.run("Renaming…", () => this.config.api.renameCategory(category.id, name));
  }

  async deleteCategory(category: Category): Promise<void> {
    const tagCount = this.tags.filter((t) => t.categoryId === category.id).length;
    const ok = await confirm(
      `Delete the category "${category.name}"${tagCount ? ` and its ${plural(tagCount, "tag")}` : ""}?\n\nYour ${this.config.noun}s and audio files are not deleted.`,
      { title: "Delete category", kind: "warning", okLabel: "Delete", cancelLabel: "Cancel" },
    );
    if (ok) await this.run("Deleting…", () => this.config.api.deleteCategory(category.id));
  }

  async createTag(categoryId: number, name: string): Promise<void> {
    await this.run("Creating tag…", async () => {
      await this.config.api.createTag(categoryId, name);
    });
  }

  async renameTag(tag: Tag, name: string): Promise<void> {
    if (name.trim() === tag.name) return;
    await this.run("Renaming…", async () => {
      const remaining = await this.config.api.renameTag(tag.id, name);
      if (remaining !== tag.id) {
        // It was merged into an existing tag: keep any filter pointing at the survivor.
        if (this.activeTagIds.delete(tag.id)) this.activeTagIds.add(remaining);
        return `Merged into the existing tag "${name.trim()}".`;
      }
    });
  }

  async deleteTag(tag: Tag): Promise<void> {
    const count = this.tagCounts.get(tag.id) ?? 0;
    if (count > 0) {
      const ok = await confirm(
        `Delete the tag "${this.tagLabel(tag)}"? It will be removed from ${this.count(count)}.\n\nYour audio files are not changed.`,
        { title: "Delete tag", kind: "warning", okLabel: "Delete", cancelLabel: "Cancel" },
      );
      if (!ok) return;
    }
    await this.run("Deleting…", () => this.config.api.deleteTag(tag.id));
  }

  async deleteEmptyTags(category: Category): Promise<void> {
    await this.run("Cleaning up…", async () => {
      const n = await this.config.api.deleteEmptyTags(category.id);
      return `Deleted ${plural(n, "empty tag")}.`;
    });
  }

  // =================================================================
  //  Playback
  // =================================================================

  /** Turns a library Track into something the shared player understands. */
  private toPlayerItem = (t: Track): PlayerItem => ({
    id: this.playerId(t),
    title: t.title,
    subtitle: [t.artist, t.album].filter(Boolean).join(" — "),
    // convertFileSrc turns C:\Music\song.mp3 into a URL the player can load.
    url: convertFileSrc(t.path),
    noEffects: !this.config.useEqualizer,
    playlist: this.config.playThrough, // music: Shuffle and Loop work; sound effects: not
    // The ♥ in the player bar (music only; sound effects have it on their cards).
    favorite: this.config.playThrough ? this.favoriteControl(t.id) : undefined,
  });

  /**
   * Lets the player bar show and flip one track's ♥ without knowing about
   * this library. It looks the track up by id each time, so it still works
   * after a rescan has replaced the track list.
   */
  private favoriteControl(trackId: number): FavoriteControl {
    const find = () => this.tracks.find((t) => t.id === trackId);
    return {
      isOn: () => {
        const track = find();
        return !!track && this.isFavorite(track);
      },
      toggle: () => {
        const track = find();
        if (track) this.toggleFavorite(track);
      },
    };
  }

  /**
   * Plays a track. On the Music page the rest of the visible list is
   * queued up after it; on the Sound Effects page it plays on its own.
   */
  play(trackId: number): void {
    if (!this.config.playThrough) {
      const track = this.tracks.find((t) => t.id === trackId);
      if (track) player.playQueue([this.toPlayerItem(track)], 0);
      return;
    }
    const list = this.visibleTracks;
    player.playQueue(list.map(this.toPlayerItem), list.findIndex((t) => t.id === trackId));
  }

  /** Plays just the selected tracks, in list order. */
  playSelection(): void {
    player.playQueue(this.selectedTracks.map(this.toPlayerItem), 0);
  }

  playSelectionNext(): void {
    player.playNext(this.selectedTracks.map(this.toPlayerItem));
  }

  queueSelection(): void {
    player.addToQueue(this.selectedTracks.map(this.toPlayerItem));
  }
}

/** plural(1, "song") → "1 song", plural(3, "song") → "3 songs" */
export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}
