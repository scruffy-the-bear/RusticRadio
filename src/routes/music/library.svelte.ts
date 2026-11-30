// =====================================================================
//  library.svelte.ts — the Music page's state and actions
// =====================================================================
//
// All the real logic lives in the shared AudioLibrary class
// (src/lib/library/audioLibrary.svelte.ts), which the Sound Effects page
// uses too. This file just makes the Music page's own copy, with
// music-flavored settings, and its drag & drop helper.

import { AudioLibrary } from "$lib/library/audioLibrary.svelte";
import { LibraryDrag } from "$lib/library/libraryDrag.svelte";
import { musicApi } from "$lib/music/api";

// One shared instance, so the library stays loaded when you switch pages and back.
export const library = new AudioLibrary({
  kind: "music",
  api: musicApi,
  noun: "song",
  folderDialogTitle: "Choose a music folder",
  mainCategories: ["genre", "mood", "playlist"],
  playThrough: true, // play the rest of the list after the song you picked
  sortByTitle: false, // keep Rust's artist → album → title order
  canDragOut: false,
  useEqualizer: true, // music goes through the Equalizer
});

/** Dragging songs onto tags, and files in from File Explorer. */
export const dragDrop = new LibraryDrag(library);
