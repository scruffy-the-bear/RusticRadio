// =====================================================================
//  api.ts — the bridge from Svelte to the Rust music commands
// =====================================================================
//
// The Music page uses the shared "audio library" commands, the ones whose
// names start with `music_` (see src-tauri/src/music/commands.rs).
// All the types and functions are defined once in src/lib/library/api.ts.
//
// Usage:   import { musicApi } from "$lib/music/api";
//          const lib = await musicApi.getLibrary();

import { makeLibraryApi } from "$lib/library/api";

export const musicApi = makeLibraryApi("music");
