// =====================================================================
//  presetBank.svelte.ts — a set of named presets you can pick, edit and save
// =====================================================================
//
// The Equalizer and the SFX Editor both have presets that work the same way:
//   * built-in presets come from the code,
//   * your own presets are saved to disk,
//   * built-ins can be updated or deleted too (all except the first one,
//     "Default", the "no effect" safety net). The code is never changed:
//     we save your edited version on top of it ("overrides"), and a list
//     of the ones you deleted ("hidden"). So "Restore" can always bring
//     the originals back.
//   * the knobs you're turning right now are saved too, so things are the
//     same next time you open the app.
//
// `S` is the shape of one preset's settings: EqSettings for the Equalizer,
// EditorSettings for the SFX Editor. (A class with <S> is "generic": it
// works with any settings shape you give it.)
//
// PresetList.svelte (next to this file) draws the preset buttons for a bank.

import { load, type Store } from "@tauri-apps/plugin-store";

/** A saved, named set of settings. */
export interface Preset<S> {
  id: string;
  name: string;
  builtIn: boolean; // came with the app (can't be renamed; can be updated/deleted, except Default)
  settings: S;
  edited?: boolean; // a built-in you've updated (its original is still in the code)
}

export interface PresetBankOptions<S> {
  /** The file it's saved in, inside the app-data folder, e.g. "equalizer.json". */
  file: string;
  /** The presets that come with the app. The FIRST one is Default and can't be changed. */
  builtIns: Preset<S>[];
  /**
   * Makes a complete, independent copy of some settings, filling any knobs
   * missing from older save files with their neutral value.
   */
  complete: (s: Partial<S> | undefined) => S;
  /** Called whenever the knobs change, so the owner can apply them to the sound. */
  onChange?: () => void;
  /** Called when YOU pick a preset or move a knob (the Equalizer uses it to switch itself on). */
  onUserEdit?: () => void;
  /** Extra things the owner wants saved in the same file (e.g. the Equalizer's on/off). */
  loadExtra?: (store: Store) => Promise<void>;
  saveExtra?: (store: Store) => void;
}

/** The names things are saved under in the file. */
const SAVE_KEYS = {
  activeId: "activePresetId",
  settings: "currentSettings",
  customPresets: "customPresets",
  overrides: "builtInOverrides",
  hidden: "hiddenBuiltIns",
};

export class PresetBank<S> {
  // ---- Reactive state ----
  /** The preset picked most recently. */
  activeId = $state("");
  /** The knobs right now. Starts as a copy of the preset; moving a slider changes only this. */
  // (It's given its real value in the constructor below; `null as unknown as S`
  //  just tells TypeScript "trust me, this gets filled in".)
  settings = $state<S>(null as unknown as S);
  /** Presets you've made. */
  customPresets = $state<Preset<S>[]>([]);
  /** Your edited versions of built-in presets, by preset id: { "lofi": {...settings} } */
  overrides = $state<Record<string, S>>({});
  /** Ids of built-in presets you've deleted. */
  hidden = $state<string[]>([]);

  private readonly options: PresetBankOptions<S>;
  private store: Store | null = null;

  constructor(options: PresetBankOptions<S>) {
    this.options = options;
    this.activeId = this.defaultPreset.id;
    this.settings = options.complete(this.defaultPreset.settings);
  }

  /** The first built-in: "no effect", can't be changed or deleted. */
  get defaultPreset(): Preset<S> {
    return this.options.builtIns[0];
  }

  // ---- Derived ----

  /** Built-ins (minus deleted ones, with your edits applied), then your own presets. */
  allPresets = $derived.by((): Preset<S>[] => {
    const builtIns = this.options.builtIns
      .filter((p) => !this.hidden.includes(p.id))
      .map((p) => {
        const edited = this.overrides[p.id];
        return edited ? { ...p, settings: edited, edited: true } : p;
      });
    return [...builtIns, ...this.customPresets];
  });
  activePreset = $derived(this.allPresets.find((p) => p.id === this.activeId) ?? this.defaultPreset);
  /** Have the knobs been moved away from the preset? (shows "Modified" + save buttons) */
  modified = $derived(JSON.stringify(this.settings) !== JSON.stringify(this.activePreset.settings));

  // ---- Loading & saving ----

  async load(): Promise<void> {
    const { complete } = this.options;
    try {
      const store = await load(this.options.file, { autoSave: 300, defaults: {} });
      this.store = store;
      const saved = (await store.get<Preset<S>[]>(SAVE_KEYS.customPresets)) ?? [];
      this.customPresets = saved.map((p) => ({ ...p, builtIn: false, settings: complete(p.settings) }));
      // Overrides go through complete() too, in case knobs were added since.
      const overrides = (await store.get<Record<string, S>>(SAVE_KEYS.overrides)) ?? {};
      this.overrides = Object.fromEntries(Object.entries(overrides).map(([id, s]) => [id, complete(s)]));
      // Default can never be hidden, even if the file was edited by hand.
      this.hidden = ((await store.get<string[]>(SAVE_KEYS.hidden)) ?? []).filter((id) => id !== this.defaultPreset.id);
      this.activeId = (await store.get<string>(SAVE_KEYS.activeId)) ?? this.defaultPreset.id;
      const current = await store.get<S>(SAVE_KEYS.settings);
      this.settings = complete(current ?? this.activePreset.settings);
      await this.options.loadExtra?.(store);
    } catch (err) {
      // Happens in a plain web browser (the dev preview). Works, just isn't saved.
      console.warn(`Could not load ${this.options.file}; using defaults.`, err);
    }
    this.options.onChange?.();
  }

  /** Writes everything to the file (the store batches writes, so this is cheap). */
  save(): void {
    const store = this.store;
    if (!store) return;
    store.set(SAVE_KEYS.activeId, this.activeId);
    store.set(SAVE_KEYS.settings, $state.snapshot(this.settings));
    store.set(SAVE_KEYS.customPresets, $state.snapshot(this.customPresets));
    store.set(SAVE_KEYS.overrides, $state.snapshot(this.overrides));
    store.set(SAVE_KEYS.hidden, $state.snapshot(this.hidden));
    this.options.saveExtra?.(store);
  }

  /** The knobs changed: apply them, then save. */
  private changed(): void {
    this.options.onChange?.();
    this.save();
  }

  /** A deep copy, so editing the copy never changes the original. */
  private copy(s: S): S {
    return this.options.complete($state.snapshot(s) as S);
  }

  // ---- Actions ----

  /** Every preset can be updated and deleted, except Default (the "no effect" safety net). */
  canChange(id: string): boolean {
    return id !== this.defaultPreset.id;
  }

  /** Pick a preset: the knobs jump to its settings. */
  select(id: string): void {
    const preset = this.allPresets.find((p) => p.id === id);
    if (!preset) return;
    this.activeId = id;
    this.settings = this.copy(preset.settings);
    this.options.onUserEdit?.();
    this.changed();
  }

  /**
   * Move one or more knobs. Usage:  bank.edit((s) => (s.reverb = 40));
   * `change` gets the live settings and changes them.
   */
  edit(change: (settings: S) => void): void {
    change(this.settings);
    this.options.onUserEdit?.();
    this.changed();
  }

  /** Undo knob changes: back to the preset as saved. */
  revert(): void {
    this.settings = this.copy(this.activePreset.settings);
    this.changed();
  }

  /** Save the current knobs as a brand-new preset. */
  saveAsNew(name: string): void {
    const preset: Preset<S> = {
      id: crypto.randomUUID(),
      name: this.uniqueName(name.trim() || "My preset"),
      builtIn: false,
      settings: this.copy(this.settings),
    };
    this.customPresets.push(preset);
    this.activeId = preset.id;
    this.changed();
  }

  /** Overwrite a preset (the active one unless `id` is given) with the current knobs. Not Default. */
  updateWithCurrent(id = this.activeId): void {
    if (!this.canChange(id)) return;
    const settings = this.copy(this.settings);
    const custom = this.customPresets.find((p) => p.id === id);
    if (custom) custom.settings = settings;
    else this.overrides[id] = settings; // a built-in: save your version on top of it
    this.activeId = id;
    this.changed();
  }

  /** Throw away your edits to a built-in preset, back to how it came with the app. */
  restoreOriginal(id: string): void {
    delete this.overrides[id];
    // If it's the one in use, the knobs follow it back.
    if (this.activeId === id) {
      const original = this.options.builtIns.find((p) => p.id === id);
      if (original) this.settings = this.copy(original.settings);
    }
    this.changed();
  }

  /** Bring back every built-in preset you deleted (your edits to the others stay). */
  restoreDeleted(): void {
    this.hidden = [];
    this.save();
  }

  rename(id: string, name: string): void {
    const preset = this.customPresets.find((p) => p.id === id);
    if (!preset || !name.trim()) return;
    preset.name = this.uniqueName(name.trim(), id);
    this.save();
  }

  /** Copy any preset (built-in too) into a new custom one you can edit. */
  duplicate(id: string): void {
    const source = this.allPresets.find((p) => p.id === id);
    if (!source) return;
    const copy: Preset<S> = {
      id: crypto.randomUUID(),
      name: this.uniqueName(`${source.name} copy`),
      builtIn: false,
      settings: this.copy(source.settings),
    };
    this.customPresets.push(copy);
    this.select(copy.id);
  }

  /** Delete a preset (any but Default). The page asks "are you sure?" first. */
  remove(id: string): void {
    if (!this.canChange(id)) return;
    if (this.options.builtIns.some((p) => p.id === id)) {
      // Built-ins are only hidden, so "Restore deleted presets" can bring them back.
      this.hidden.push(id);
      delete this.overrides[id];
    } else {
      this.customPresets = this.customPresets.filter((p) => p.id !== id);
    }
    // If it was the active one, the knobs stay as they are, now under Default.
    if (this.activeId === id) this.activeId = this.defaultPreset.id;
    this.save();
  }

  /** "Bass Boost" → "Bass Boost 2" if that name is taken. */
  private uniqueName(name: string, ignoreId?: string): string {
    const taken = (n: string) =>
      this.allPresets.some((p) => p.id !== ignoreId && p.name.toLowerCase() === n.toLowerCase());
    if (!taken(name)) return name;
    let n = 2;
    while (taken(`${name} ${n}`)) n++;
    return `${name} ${n}`;
  }
}
