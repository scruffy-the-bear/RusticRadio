// =====================================================================
//  editorSettings.ts — every knob in the SFX Editor, plus its built-in presets
// =====================================================================
//
// The editor has all of the Equalizer's knobs (EqSettings: 10 bands,
// distortion, reverb …) PLUS a few that only make sense when editing one
// sound file:
//
//   speed    faster = shorter and higher, slower = longer and deeper
//            (like speeding up a tape: pitch and speed change together)
//   fadeIn   seconds to fade up from silence at the start
//   fadeOut  seconds to fade down to silence at the end
//   reverse  play it backwards
//
// Want a new built-in preset, or to change one? See EDITOR_PRESETS below.
// Note: if you already pressed "Update" on a built-in in the app, your saved
// version wins over the code. Right-click it → "Restore original settings".

import { BANDS, ECHO_CONTROLS, EFFECT_CONTROLS, FLAT, type EffectControl, type EqSettings } from "$lib/equalizer/eqSettings";
import type { Preset } from "$lib/presets/presetBank.svelte";

export interface EditorSettings extends EqSettings {
  /** Playback speed in % (25 … 200). 100 = normal. */
  speed: number;
  /** Fade-in length in seconds (0 = none). */
  fadeIn: number;
  /** Fade-out length in seconds (0 = none). */
  fadeOut: number;
  /** Play the sound backwards. */
  reverse: boolean;
}

/** "No effect": every knob in its neutral spot. */
export const EDITOR_FLAT: EditorSettings = {
  ...FLAT,
  speed: 100,
  fadeIn: 0,
  fadeOut: 0,
  reverse: false,
};

/** The knob names that hold a number (so: not `bands` or `reverse`). */
export type EditorKnob = Exclude<keyof EditorSettings, "bands" | "reverse">;

const seconds = (v: number) => (v === 0 ? "Off" : `${v.toFixed(2).replace(/0$/, "")} s`);

/** The "Shape" sliders: things that change the sound's length and edges. */
export const SHAPE_CONTROLS: EffectControl<EditorKnob>[] = [
  {
    key: "speed",
    label: "Speed & pitch",
    hint: "Faster = shorter and squeakier. Slower = longer and deeper.",
    min: 25,
    max: 200,
    step: 1,
    scale: "log", // so 100% sits nicely in the middle of the slider
    format: (v) => (v === 100 ? "Normal" : `${Math.round(v)}%`),
  },
  { key: "fadeIn", label: "Fade in", hint: "Starts silent and fades up.", min: 0, max: 3, step: 0.05, format: seconds },
  { key: "fadeOut", label: "Fade out", hint: "Fades down to silence at the end.", min: 0, max: 3, step: 0.05, format: seconds },
];

/** The effect sliders: the Equalizer's, plus echo. */
export const EDITOR_EFFECT_CONTROLS: EffectControl<EditorKnob>[] = [...EFFECT_CONTROLS, ...ECHO_CONTROLS];

/**
 * Settings loaded from disk might be from an older version of the app that
 * didn't have every knob. Fill any gaps from EDITOR_FLAT. Also makes a copy.
 */
export function completeEditorSettings(s: Partial<EditorSettings> | undefined): EditorSettings {
  const bands = BANDS.map((_, i) => s?.bands?.[i] ?? 0);
  return { ...EDITOR_FLAT, ...s, bands };
}

/** Shortcut for writing presets: start flat, change only what's listed. */
function preset(id: string, name: string, changes: Partial<EditorSettings>): Preset<EditorSettings> {
  return { id, name, builtIn: true, settings: completeEditorSettings(changes) };
}

export const EDITOR_PRESETS: Preset<EditorSettings>[] = [
  preset("default", "No effect", {}),
  preset("big-hall", "Big Hall", { reverb: 70, bands: [2, 1, 0, 0, 0, 0, 0, 1, 2, 2], output: -1 }),
  preset("small-room", "Small Room", { reverb: 25, highCut: 9000 }),
  preset("distortion", "Distortion", { drive: 70, bands: [0, 1, 2, 2, 2, 3, 2, 1, 0, -2], output: -5 }),
  preset("8-bit", "8-bit", { crush: 80, retro: 50, drive: 20, output: -4 }),
  preset("lofi", "Lofi", {
    bands: [-2, 0, 2, 2.5, 1.5, 0, -1, -3, -6, -10],
    lowCut: 110,
    highCut: 4200,
    drive: 12,
    crush: 20,
    retro: 8,
    reverb: 12,
    wobble: 45,
    crackle: 40,
  }),
  preset("telephone", "Telephone", { bands: [0, 0, 0, 2, 4, 5, 3, 0, 0, 0], lowCut: 400, highCut: 3400, drive: 20 }),
  preset("megaphone", "Megaphone", { bands: [0, 0, 0, 0, 3, 6, 6, 2, 0, 0], lowCut: 600, highCut: 4500, drive: 55, output: -4 }),
  preset("underwater", "Underwater", { bands: [4, 4, 3, 0, 0, 0, 0, 0, 0, 0], highCut: 420, wobble: 55, reverb: 35, output: 2 }),
  preset("canyon-echo", "Canyon Echo", { echo: 55, echoTime: 450, reverb: 20 }),
  preset("slapback", "Slapback", { echo: 35, echoTime: 110 }),
  preset("chipmunk", "Chipmunk", { speed: 160 }),
  preset("slow-motion", "Slow Motion", { speed: 60, reverb: 30, output: 1 }),
  preset("monster", "Monster", { speed: 70, drive: 35, bands: [5, 4, 2, 0, 0, -1, -2, -3, -4, -6], output: -3 }),
  preset("ghost", "Ghost", { speed: 85, reverb: 75, wobble: 40, highCut: 6000, echo: 25, echoTime: 380, fadeIn: 0.3 }),
  preset("reversed", "Reversed", { reverse: true }),
];
