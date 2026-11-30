// =====================================================================
//  sfxLibrary.svelte.ts — the Sound Effects page's state and actions
//  (Lives in src/lib, not the page folder, because the SFX Editor uses it
//  too: exported sounds get added to this library.)
// =====================================================================
//
// The Sound Effects page works just like the Music page, so it uses the
// same AudioLibrary class (src/lib/library/audioLibrary.svelte.ts), with
// a few different settings. It talks to the `sfx_` Rust commands, which
// keep everything in a separate file (sfx.db), apart from your music.

import { AudioLibrary } from "$lib/library/audioLibrary.svelte";
import { LibraryDrag } from "$lib/library/libraryDrag.svelte";
import { sfxApi } from "$lib/sfx/api";

// One shared instance, so the library stays loaded when you switch pages and back.
export const sfxLibrary = new AudioLibrary({
  kind: "sfx",
  api: sfxApi,
  noun: "sound",
  folderDialogTitle: "Choose a sound effects folder",
  mainCategories: ["type", "mood"],
  playThrough: false, // clicking ▶ previews just that one sound
  sortByTitle: true, // sound effects rarely have an artist, so sort by name
  canDragOut: true, // drag sounds out into a video editor
  useEqualizer: false, // hear each sound exactly as it is (the Equalizer is for music)
});

/** Dragging sounds onto tags, files in from File Explorer, and sounds out into other apps. */
export const sfxDrag = new LibraryDrag(sfxLibrary);
