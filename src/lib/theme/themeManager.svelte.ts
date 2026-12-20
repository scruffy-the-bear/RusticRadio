// =====================================================================
//  themeManager.svelte.ts — remembers your theme and your color presets
// =====================================================================
//
// This is the "brain" of the theme system. A theme has two parts:
//   * the SKIN: the whole look of the app (Default, Early Web, Y2K, Frutiger
//     Aero). They're listed in skins/skins.ts.
//   * the COLOR PRESET: Light, Dark or one you made. Only the Default skin
//     uses these; the other skins bring their own colors.
//
// This file keeps track of both, saves them to disk whenever they change,
// and loads them back when the app starts.
//
// Any page can use it:
//     import { theme } from "$lib/theme/themeManager.svelte";
//     theme.selectSkin("aero");
//     theme.select("dark");
//
// WHY ".svelte.ts"? That file ending lets us use Svelte's `$state(...)`
// outside a component. `$state` makes a value "reactive": when it
// changes, every part of the screen that shows it updates by itself.
//
// WHERE IS IT SAVED? In a file called settings.json in the app's data folder.
// On Windows: %APPDATA%\com.rusticradio.app\settings.json
// On Linux:   ~/.local/share/com.rusticradio.app/settings.json
// The Tauri "store" plugin handles reading and writing that file.

import { load, type Store } from "@tauri-apps/plugin-store";
import { BUILT_IN_PRESETS, DARK_PRESET } from "./builtInPresets";
import type { ColorKey, ThemeColors, ThemePreset } from "./colorTokens";
import { DEFAULT_SKIN, skinById, type Skin, type SkinId } from "./skins/skins";

// The names of the entries inside settings.json.
const SAVE_KEYS = {
  activeId: "theme.activePresetId",
  customPresets: "theme.customPresets",
  lastCustomId: "theme.lastCustomPresetId",
  skin: "theme.skin",
  motion: "theme.movingDecorations",
  launches: "app.launches",
};

class ThemeManager {
  // ---- Reactive state (the screen updates when these change) ----

  /** Which skin is on. */
  skinId = $state<SkinId>(DEFAULT_SKIN.id);

  /** Let the skins move things around (GIFs, clouds, the Flash intro)? */
  motion = $state(true);

  /** True while a skin's intro (like the Y2K "Flash" one) is playing. */
  splashOpen = $state(false);

  /** How many times the app has been opened. The Early Web skin shows it as its hit counter. */
  launches = $state(1);

  /** The id of the preset that's currently applied. */
  activeId = $state<string>(DARK_PRESET.id);

  /** All presets the user has made. */
  customPresets = $state<ThemePreset[]>([]);

  /** The custom preset used most recently, so the "Custom" button reopens it. */
  lastCustomId = $state<string | null>(null);

  // ---- Not reactive ----

  /** The open settings file. Stays `null` until load() finishes. */
  private store: Store | null = null;

  // ---- Derived values (computed from the state above) ----

  /** The skin that's on. */
  get skin(): Skin {
    return skinById(this.skinId);
  }

  /** The colors to paint: the skin's own, or your preset's if the skin has none. */
  get colors(): ThemeColors {
    return this.skin.colors ?? this.activePreset.colors;
  }

  /** Built-in presets followed by custom ones. */
  get allPresets(): ThemePreset[] {
    return [...BUILT_IN_PRESETS, ...this.customPresets];
  }

  /** The preset object that's active. Falls back to Dark if the id is unknown. */
  get activePreset(): ThemePreset {
    return this.allPresets.find((p) => p.id === this.activeId) ?? DARK_PRESET;
  }

  // ---- Loading & saving ----

  /** Read the saved theme from disk. Called once at app startup. */
  async load(): Promise<void> {
    try {
      // autoSave: 300 → writes the file 300ms after the last change,
      // so dragging a color picker doesn't write to disk 100 times a second.
      this.store = await load("settings.json", { autoSave: 300, defaults: {} });

      const saved = (await this.store.get<ThemePreset[]>(SAVE_KEYS.customPresets)) ?? [];
      // If a new color token was added since a preset was saved, fill
      // the missing color from Dark so nothing ends up blank.
      this.customPresets = saved.map((p) => ({
        ...p,
        builtIn: false,
        colors: { ...DARK_PRESET.colors, ...p.colors },
      }));
      this.activeId = (await this.store.get<string>(SAVE_KEYS.activeId)) ?? DARK_PRESET.id;
      this.lastCustomId = (await this.store.get<string>(SAVE_KEYS.lastCustomId)) ?? null;

      this.motion = (await this.store.get<boolean>(SAVE_KEYS.motion)) ?? true;
      // skinById() turns a name we don't know into Default.
      this.skinId = skinById((await this.store.get<string>(SAVE_KEYS.skin)) ?? DEFAULT_SKIN.id).id;
      this.openSplash();

      this.launches = ((await this.store.get<number>(SAVE_KEYS.launches)) ?? 0) + 1;
      this.store.set(SAVE_KEYS.launches, this.launches);
    } catch (err) {
      // Happens if the page is opened in a normal web browser instead of
      // the app. The theme still works, it just won't be saved.
      console.warn("Could not load saved theme; using defaults.", err);
    }
  }

  /** Write the current state into the settings file. */
  private save(): void {
    if (!this.store) return;
    // $state.snapshot turns Svelte's reactive objects back into plain
    // data that can be written to a JSON file.
    this.store.set(SAVE_KEYS.activeId, this.activeId);
    this.store.set(SAVE_KEYS.customPresets, $state.snapshot(this.customPresets));
    this.store.set(SAVE_KEYS.lastCustomId, this.lastCustomId);
    this.store.set(SAVE_KEYS.skin, this.skinId);
    this.store.set(SAVE_KEYS.motion, this.motion);
  }

  // ---- Actions (what the Settings page calls) ----

  /** Switch the whole look of the app. */
  selectSkin(id: SkinId): void {
    if (id === this.skinId) return;
    this.skinId = id;
    this.openSplash();
    this.save();
  }

  /** Switch moving decorations on or off. */
  setMotion(on: boolean): void {
    this.motion = on;
    this.save();
  }

  /** Play the skin's intro, if it has one (and animations are allowed). */
  private openSplash(): void {
    this.splashOpen = this.skin.Splash !== null && this.motion;
  }

  /** Switch to a color preset by its id. */
  select(id: string): void {
    this.activeId = id;
    if (this.isCustom(id)) this.lastCustomId = id;
    this.save();
  }

  /** Is this the id of a user-made preset? */
  isCustom(id: string): boolean {
    return this.customPresets.some((p) => p.id === id);
  }

  /**
   * What the "Custom" button does: reopen the last custom preset you used,
   * or make a new one if you don't have any yet.
   */
  openCustom(): void {
    const last = this.customPresets.find((p) => p.id === this.lastCustomId);
    const target = last ?? this.customPresets[0];
    if (target) this.select(target.id);
    else this.createPreset();
  }

  /** Make a new custom preset, starting from the colors on screen right now. */
  createPreset(): void {
    const preset: ThemePreset = {
      id: crypto.randomUUID(), // a random unique id
      name: this.nextFreeName(),
      builtIn: false,
      colors: { ...this.activePreset.colors }, // copy, so the original isn't changed
    };
    this.customPresets.push(preset);
    this.select(preset.id);
  }

  /** Change one color of a custom preset. */
  setColor(presetId: string, key: ColorKey, value: string): void {
    const preset = this.customPresets.find((p) => p.id === presetId);
    if (!preset) return; // built-in presets can't be found here, so they can't be edited
    preset.colors[key] = value;
    this.save();
  }

  /** Rename a custom preset. */
  rename(presetId: string, name: string): void {
    const preset = this.customPresets.find((p) => p.id === presetId);
    if (!preset) return;
    preset.name = name;
    this.save();
  }

  /** Delete a custom preset. If it was active, fall back to Dark. */
  remove(presetId: string): void {
    this.customPresets = this.customPresets.filter((p) => p.id !== presetId);
    if (this.lastCustomId === presetId) this.lastCustomId = null;
    if (this.activeId === presetId) this.activeId = DARK_PRESET.id;
    this.save();
  }

  /** Finds a name like "Custom 1", "Custom 2"... that isn't taken yet. */
  private nextFreeName(): string {
    let n = 1;
    while (this.customPresets.some((p) => p.name === `Custom ${n}`)) n++;
    return `Custom ${n}`;
  }
}

// Create ONE shared manager for the whole app. Every file that imports
// `theme` gets this same object, so they all see the same colors.
export const theme = new ThemeManager();
