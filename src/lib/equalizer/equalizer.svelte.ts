// =====================================================================
//  equalizer.svelte.ts — the Equalizer's state: presets, knobs, on/off
// =====================================================================
//
// The presets (built-ins you can update/delete/restore, your own presets,
// the knobs you're turning right now) are handled by a PresetBank
// (src/lib/presets/presetBank.svelte.ts), the same kind the SFX Editor uses.
// This file adds what's special about the Equalizer:
//   * the big On/Off switch
//   * sending the knobs to the music player
//
// It lives in src/lib (not the page folder) because it has to load at app
// startup, so your EQ applies to music before you ever open the page.
// +layout.svelte calls equalizer.load().
//
// Saved in equalizer.json, next to settings.json:
//   %APPDATA%\com.rusticradio.app\equalizer.json

import { player } from "$lib/player/player.svelte";
import { PresetBank } from "$lib/presets/presetBank.svelte";
import { BUILT_IN_PRESETS, FLAT, completeSettings, type EqKnob, type EqSettings } from "./eqSettings";

class Equalizer {
  /** The big On/Off switch. Off = everything plays untouched. */
  enabled = $state(true);

  /** The presets and the current knobs. */
  readonly presets = new PresetBank<EqSettings>({
    file: "equalizer.json",
    builtIns: BUILT_IN_PRESETS,
    complete: completeSettings,
    onChange: () => this.apply(),
    // Picking a preset or touching a knob while switched off would do
    // nothing audible, which is confusing, so it switches back on.
    onUserEdit: () => (this.enabled = true),
    loadExtra: async (store) => {
      this.enabled = (await store.get<boolean>("enabled")) ?? true;
    },
    saveExtra: (store) => store.set("enabled", this.enabled),
  });

  /** The knobs right now. */
  get settings(): EqSettings {
    return this.presets.settings;
  }

  load(): Promise<void> {
    return this.presets.load();
  }

  /** Send the knobs to the player (or neutral knobs when switched off). */
  private apply(): void {
    player.setEffects($state.snapshot(this.enabled ? this.presets.settings : FLAT));
  }

  setEnabled(on: boolean): void {
    this.enabled = on;
    this.apply();
    this.presets.save();
  }

  setBand(index: number, gain: number): void {
    this.presets.edit((s) => (s.bands[index] = gain));
  }

  setEffect(key: EqKnob, value: number): void {
    this.presets.edit((s) => (s[key] = value));
  }
}

export const equalizer = new Equalizer();
