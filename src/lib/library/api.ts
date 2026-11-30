// =====================================================================
//  api.ts — the bridge from Svelte to the Rust library code
// =====================================================================
//
// The Music page and the Sound Effects page are both "audio libraries":
// folders of files, organized with categories and tags. Rust has the same
// set of commands for each, just with a different start to the name:
//
//     music_get_library   → reads library.db (your music)
//     sfx_get_library     → reads sfx.db     (your sound effects)
//
// `makeLibraryApi("music")` builds the typed functions for one of them.
// src/lib/music/api.ts and src/lib/sfx/api.ts each make one.
//
// `invoke("command_name", { args })` calls a Rust function marked
// #[tauri::command] and waits for its answer. Argument names are camelCase
// here; Tauri converts them to Rust's snake_case (trackIds → track_ids).

import { invoke } from "@tauri-apps/api/core";

// ---- Types: these mirror the structs in src-tauri/src/music/models.rs ----

export interface Folder {
  id: number;
  path: string;
}

export interface Track {
  id: number;
  folderId: number | null; // null = a "loose" file dragged in from outside your folders
  path: string;
  title: string;
  artist: string | null; // null = the file had no artist
  album: string | null;
  duration: number; // seconds
  tagIds: number[];
}

export interface Category {
  id: number;
  name: string;
  builtin: boolean; // true for Favorites and Music/SFXs: can't be renamed or deleted
}

export interface Tag {
  id: number;
  categoryId: number;
  name: string;
  builtin: boolean; // true for the hidden "Favorite" tag and the "All" tag every file has
}

export interface Library {
  tracks: Track[];
  categories: Category[];
  tags: Tag[];
  removedCount: number; // files you removed from the app (they can be brought back)
  favoriteTagId: number; // the hidden "Favorite" tag (the ♥)
  allTagId: number; // the built-in "All" tag that every file has
}

export interface ScanReport {
  added: number;
  removed: number;
}

export interface ImportReport {
  added: number;
  tagged: number;
}

/** Which set of Rust commands to talk to. */
export type LibraryKind = "music" | "sfx";

/** Builds the typed command functions for one library. */
export function makeLibraryApi(kind: LibraryKind) {
  // `${kind}_get_library` becomes "music_get_library" or "sfx_get_library".
  const call = <T>(name: string, args?: Record<string, unknown>) => invoke<T>(`${kind}_${name}`, args);

  return {
    // ---- Library & folders ----
    getLibrary: () => call<Library>("get_library"),
    listFolders: () => call<Folder[]>("list_folders"),
    addFolder: (path: string) => call<ScanReport>("add_folder", { path }),
    removeFolder: (folderId: number) => call<void>("remove_folder", { folderId }),
    rescan: () => call<ScanReport>("rescan"),
    /** Files/folders dragged in from File Explorer, optionally dropped on a tag. */
    importPaths: (paths: string[], tagId: number | null) => call<ImportReport>("import_paths", { paths, tagId }),
    /** Removes files from the app (files on disk are untouched). Returns how many. */
    removeTracks: (trackIds: number[]) => call<number>("remove_tracks", { trackIds }),
    /** Brings back every file removed from the app. */
    restoreRemoved: () => call<ScanReport>("restore_removed"),

    // ---- Tagging ----
    tagTracks: (trackIds: number[], tagId: number) => call<void>("tag_tracks", { trackIds, tagId }),
    untagTracks: (trackIds: number[], tagId: number) => call<void>("untag_tracks", { trackIds, tagId }),

    // ---- Categories ----
    createCategory: (name: string) => call<Category>("create_category", { name }),
    renameCategory: (categoryId: number, name: string) => call<void>("rename_category", { categoryId, name }),
    deleteCategory: (categoryId: number) => call<void>("delete_category", { categoryId }),

    // ---- Tags ----
    createTag: (categoryId: number, name: string) => call<Tag>("create_tag", { categoryId, name }),
    /** Returns the id of the tag that remains (renaming onto an existing name merges them). */
    renameTag: (tagId: number, name: string) => call<number>("rename_tag", { tagId, name }),
    deleteTag: (tagId: number) => call<void>("delete_tag", { tagId }),
    deleteEmptyTags: (categoryId: number) => call<number>("delete_empty_tags", { categoryId }),
  };
}

/** The type of what makeLibraryApi returns (handy for the AudioLibrary class). */
export type LibraryApi = ReturnType<typeof makeLibraryApi>;
