# Rustic Radio — project guide

A desktop app for organizing and playing audio: a music library, live radio
with song detection, equalizers, and a sound-effects library for video editing.
Built with **Tauri 2** (Rust backend) + **SvelteKit / Svelte 5** (UI), for
Windows and Linux.

> This file is read automatically at the start of every Claude session.
> It's also a map of the project for humans. Keep it up to date when
> something important changes.

## Who this is for

- The owner is a **beginner programmer learning as they build**. Every file
  starts with a header comment explaining its job, and inline comments explain
  Rust/Svelte concepts in plain words. **Keep doing this in all new code.**
- The app is also for a **very non-tech-savvy friend**, who runs a standalone
  `.exe`. UI text should be plain and friendly, and destructive actions must ask
  first.

## Pages & status

| # | Page | Status |
|---|------|--------|
| 1 | App shell + Settings (themes, run on startup) | ✅ done |
| 2 | Music: library, tags, Favorites, player | ✅ done |
| 3 | Radio: iHeart search/links, saved stations, song detection + history | ✅ done |
| 4 | Equalizer: 10 bands + effects, presets, waveform visual | ✅ done |
| 5 | Sound Effects: grid library (own sfx.db) + drag out into DaVinci etc. | ✅ done |
| 6 | SFX Editor: drop in one file, EQ + effects + editable presets, export WAV | ✅ done |

`reference-radio/` (if present) is the owner's earlier **Python** radio app,
kept as a reference to port ideas from. It's not part of the build. Don't run it
or copy secrets out of it.

## Layout

```
src/                              Svelte UI
  app.css                         global styles; ALL colors are var(--color-*)
  lib/
    theme/                        theme presets (colorTokens, builtInPresets,
                                  applyTheme, themeManager.svelte.ts)
    player/player.svelte.ts       the ONE shared audio player (PlayerItem queue)
    equalizer/                    eqSettings (EqSettings type, built-in presets,
                                  slider lists), effectChain (THE Web Audio
                                  effect chain, works on any context, incl.
                                  offline), audioEngine (player: chain +
                                  analyser + volume), equalizer.svelte.ts
                                  (on/off + a PresetBank), BandSliders and
                                  EffectSliders (prop-driven, shared)
    presets/                      presetBank.svelte.ts (generic PresetBank<S>:
                                  built-ins w/ overrides/hidden, custom presets,
                                  saved to a store file), PresetList.svelte
    sfxEditor/                    editorSettings (EditorSettings = EqSettings +
                                  speed/fades/reverse, EDITOR_PRESETS), render
                                  (OfflineAudioContext render, trim, fades),
                                  wav (16/24-bit encoder;
                                  choice saved as `bitDepth`), api, sfxEditor.svelte.ts
                                  (open, preview, background render, export)
    contextMenu/                  our own right-click menu (showContextMenu)
    components/                   Sidebar, PlayerBar, ContextMenu, MenuList,
                                  InlineInput (rename-in-place text box)
    library/                      SHARED by Music + Sound Effects:
                                  api.ts (types + makeLibraryApi("music"|"sfx")),
                                  audioLibrary.svelte.ts (AudioLibrary class:
                                  all page logic, configured per page),
                                  libraryDrag.svelte.ts (drag onto tags, files
                                  in, files out), dragOut.ts (OS drag via
                                  tauri-plugin-drag), trackMenu.ts, TagPanel,
                                  SelectionBar, FoldersMenu, DragOverlays
    music/api.ts                  musicApi = makeLibraryApi("music")
    sfx/                          api.ts (sfxApi), sfxLibrary.svelte.ts (in lib
                                  because the SFX Editor adds exports to it)
    radio/api.ts                  typed invoke() wrappers for the radio commands
  routes/                         one folder per page (SvelteKit routing)
    +layout.svelte                sidebar + page + player bar; blocks the
                                  Windows right-click menu (except in text boxes)
    music/                        library.svelte.ts = this page's AudioLibrary
                                  + LibraryDrag instances; TrackList
    sfx/                          SoundGrid (cards; right-click → Edit in SFX Editor)
    sfx-editor/                   EditorWaveform (before/after picture)
    radio/                        radio.svelte.ts = page state & logic;
                                  NowPlayingCard, StationList, SongHistory
    settings/                     ThemeSection, StartupSection
    equalizer/                    Waveform (live analyser picture)
src-tauri/src/                    Rust backend
  lib.rs                          plugins, DB setup, command registration
  database.rs                     SQLite schema + versioned migrations
  music/                          models, scanner, library (pure DB logic),
                                  commands (thin Tauri wrappers), tests
  radio/                          models, resolver (iHeart API + search, takes
                                  a `fetch` fn so tests stay offline),
                                  nowplaying (ICY song watcher thread),
                                  library (saved stations, history), commands
  sfx/                            commands (sfx_* = music/library.rs functions
                                  run on sfx.db), tests
  sfx_editor/                     files (read audio, save_wav: .wav only, never
                                  the original), commands (raw-bytes IPC), tests
```

## Conventions

- **One folder per page**, frontend (`src/routes/<page>/`) and backend
  (`src-tauri/src/<page>/`). Shared things go in `src/lib/`.
- **State and logic live in a `*.svelte.ts` file** (a class with `$state` /
  `$derived`, exported as a single instance). `.svelte` components mostly just
  draw and call into it.
- **Rust:** `library.rs`-style files hold pure functions that take a
  `&Connection`, so they're testable. `commands.rs` holds thin `async`
  `#[tauri::command]` wrappers. **New commands must be added to
  `generate_handler!` in `lib.rs`** and get a typed wrapper in `src/lib/<x>/api.ts`.
  Structs use `#[serde(rename_all = "camelCase")]` and are mirrored as TS
  interfaces.
- **Colors:** never hard-code them. Use `var(--color-…)`. Tokens are listed in
  `src/lib/theme/colorTokens.ts`.
- **Layout must not jump under the mouse.** Reserve space, or use
  `visibility: hidden`, instead of inserting elements above lists.
- **Right-click:** anything with useful actions gets `showContextMenu(e, items)`.
- **Destructive actions** use `confirm()` from `@tauri-apps/plugin-dialog`, and
  never delete the user's actual audio files.
- **The database** uses `PRAGMA user_version` migrations in `database.rs`.
  Never break existing libraries: add a migration step and a test for it.

## Commands

Run from the project root (PowerShell). Rust is in `%USERPROFILE%\.cargo\bin`,
and Node is v26.

```powershell
npm run tauri dev        # run the app with hot reload
npm run check            # Svelte/TypeScript type check (keep at 0 errors, 0 warnings)
npm run build:exe        # standalone exe -> release\RusticRadio.exe (for the friend)
```

```powershell
cd src-tauri; cargo test # Rust tests (keep them passing; add tests for new DB logic)
```

## Testing the UI without the Rust backend

`.claude/launch.json` has a `ui` config (Vite on port 1420) for the in-app
browser preview. There's no Tauri there, so `invoke()` fails. To test pages,
inject a fake backend before navigating client-side:

```js
window.__TAURI_INTERNALS__ = { convertFileSrc: p => p, invoke: async (cmd, args) => { /* return fake data */ } };
document.querySelector('a[href="/music"]').click(); // client-side nav keeps the mock
```

Notes:
- The dialog plugin's `confirm()` goes through `plugin:dialog|message`, and the
  mock should return the OK button's label.
- Screenshots are scaled down from the real window, so click real elements via
  JS (`getBoundingClientRect`) rather than screenshot coordinates.

## Gotchas we've hit

- **Never write the placeholder `%sveltekit.body%` in an `app.html` comment.**
  SvelteKit fills in the first occurrence.
- **Tauri versions must match:** npm `@tauri-apps/api` and the Rust `tauri`
  crate must be on the same minor version (pinned to `~2.12`). The build fails
  with "version mismatched Tauri packages" otherwise.
- **Asset protocol:** the player loads files via `convertFileSrc`. Tauri only
  serves allowed paths, so each music folder and loose file is allowed at
  runtime (`allow_playback_from` in `music/commands.rs`, plus at startup in
  `lib.rs`).
- **Native drag-drop vs HTML5 DnD:** Tauri's file-drop handler (needed for
  dragging files in from Explorer) disables HTML5 drag & drop on Windows. So
  in-app dragging uses pointer events (`dragDrop.svelte.ts`).
- **EQ + CORS:** the player's main `<audio>` has `crossOrigin="anonymous"` and
  feeds `audioEngine.ts`. Tauri's asset protocol and iHeart streams both send
  `Access-Control-Allow-Origin`, so no proxy is needed. A stream WITHOUT CORS
  would play silent through Web Audio, so on error the player retries it on a
  second, plain `<audio>` (no effects) and sets `player.effectsActive = false`.
  The engine handles volume (fx element stays at volume 1).
- **Sound effects skip the Equalizer.** A PlayerItem with `noEffects: true`
  plays on the plain `<audio>`. The SFX library sets it via
  `LibraryConfig.useEqualizer: false`, so you hear the real file.
- **Shuffle & Loop** only apply to items with `playlist: true` (music, set
  from `LibraryConfig.playThrough`). `player.queue` is `$state.raw`: always
  REPLACE it, never push/splice, because shuffle finds items by identity in
  `unshuffled` (the real order, used to un-shuffle). Not saved between runs.
- The bit crusher is an AudioWorklet loaded from a Blob URL (code is a string
  in effectChain.ts). It must be loaded per context, so offline renders
  `await chain.ready` before `startRendering()`.
- **One effect chain, three uses:** `EffectChain` (music player via
  AudioEngine, editor live preview, editor offline export with
  `{ instant: true }` so knobs don't glide in). `echo`/`echoTime` are in
  EqSettings but only the editor shows them (ECHO_CONTROLS).
- **PresetBank keeps the old equalizer.json keys** (activePresetId,
  currentSettings, customPresets, builtInOverrides, hiddenBuiltIns, + the
  Equalizer's own `enabled`). Don't rename them or saved EQs are lost.
- **SFX Editor file IPC** uses raw bytes: `editor_read_file` returns a
  `tauri::ipc::Response` (JS gets an ArrayBuffer); `editor_save_wav` takes a
  `Request` whose body is the WAV and whose headers carry `path`/`original`
  (encodeURIComponent'd; decoded by `files::percent_decode`).
- **Radio playback** goes through the shared `<audio>` player (PlayerItem with
  `live: true`). iHeart's `secure_shoutcast_stream` is AAC and plays fine;
  HLS-only stations may not. Resuming a live item reconnects (jumps to "now").
- **Song detection** = `radio/nowplaying.rs`: a second, quiet connection with
  `Icy-MetaData: 1` reads `StreamTitle` and emits `radio-now-playing`. iHeart
  uses TWO formats: `title="..",artist=".."` and `Artist - text="Title" ...`
  (both tested). Fingerprinting (AudD/ACRCloud) could be a fallback someday.
- iHeart APIs used (no key needed): `api.iheart.com/api/v2/content/liveStations/<id>`
  and `/api/v3/search/all?keywords=..&station=true`. `cargo test -- --ignored`
  runs a real-internet check against them.
- **SFX reuse music code on a separate DB.** `database::open_sfx` makes
  `sfx.db` with the same tables as the music part of `library.db` (own
  `user_version` numbering, currently 3). Commands take `State<SfxDb>`.
  Frontend: one `AudioLibrary` class, two instances, configured by
  `LibraryConfig` (noun, playThrough, sortByTitle, canDragOut ...).
- **No metadata tags.** Scanning reads title/artist/album (for the list
  columns) but creates NO categories/tags from metadata (removed in
  library.db v5 / sfx.db v3, which also deleted the old artist/album/genre
  categories). Every file always has the built-in **All** tag, in an
  undeletable category: "Music" (library.db) / "SFXs" (sfx.db).
  `database::ensure_all_tag` adds it to every track on each startup, and
  `insert_track` adds it to new ones. It can't be untagged, renamed or
  deleted. `Library` sends `favoriteTagId` + `allTagId`: the frontend must
  use those, NOT `find(t => t.builtin)` (there are two built-in tags now).
  Built-in tags are hidden from a file's own tag list.
- **Remove from app** (right-click, Delete key, Selection bar; bulk OK) calls
  `library::remove_tracks`: deletes the rows and, for files inside a library
  folder, records the path in `removed_files` so rescans skip it. Adding the
  folder/file again on purpose un-removes it; "Bring back" in the Folders
  menu clears the list. Files on disk are never touched.
- **Drag-out to other apps** (SFX only): an in-app pointer drag starts as
  usual; when the mouse reaches the window edge, `libraryDrag` hands off to
  `plugin:drag|start_drag` (tauri-plugin-drag, Windows OLE DoDragDrop, COPY
  mode). Windows eats the mouse-up, so in-app drag state is reset at hand-off.
  The `pointerleave` backup only counts within 40px of an edge (it can fire
  mid-window, which used to steal drags meant for a tag).
  Dragging back onto a tag arrives as a normal file drop. Can't be tested in
  the browser preview beyond checking the invoke call.
- `run on startup` registers whatever exe is running. The dev build registers
  the dev exe.

## Disk space

`src-tauri/target` (Rust build cache) is most of the project's size (~17 GB:
debug ~15 GB, release ~2 GB). Safe to delete with `cd src-tauri; cargo clean`;
the next build just takes longer. The libraries store file paths only.

## User data locations

`%APPDATA%\com.rusticradio.app\` (Linux: `~/.local/share/com.rusticradio.app/`):
- `library.db`: music library + radio stations/history (SQLite)
- `sfx.db`: sound-effects library (SQLite, same tables as the music part)
- `settings.json`: theme presets etc. (tauri-plugin-store)
- `equalizer.json`: EQ on/off, current knobs, custom presets
- `sfx-editor.json`: SFX Editor current knobs, custom/edited presets
