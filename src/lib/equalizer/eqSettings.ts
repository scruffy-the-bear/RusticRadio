// =====================================================================
//  eqSettings.ts — what an equalizer setting IS, plus the built-in presets
// =====================================================================
//
// An "EqSettings" is every knob on the Equalizer page, written down as data.
// A preset is just a name + one of these. Saving a preset = saving this object.
//
// The sound itself is made in effectChain.ts, which reads these numbers.
// The Equalizer page (src/routes/equalizer) draws a slider for each one.
//
// Want a new built-in preset, or to change one? See BUILT_IN_PRESETS at the
// bottom. Note: if YOU already pressed "Update" on a built-in in the app, your
// saved version wins over the code. Right-click it → "Restore original".

/** The 10 frequency bands, in Hz (vibrations per second). Low = bass, high = treble. */
export const BANDS = [32, 64, 125, 250, 500, 1000, 2000, 4000, 8000, 16000] as const;

/** How far each band can go up or down, in decibels (dB). +6 dB sounds about twice as loud. */
export const BAND_RANGE = 12;

export interface EqSettings {
  /** One boost/cut per band in BANDS, in dB (-12 … +12). 0 = unchanged. */
  bands: number[];
  /** Removes sound BELOW this frequency (Hz). 20 = off. Makes things thin/tinny. */
  lowCut: number;
  /** Removes sound ABOVE this frequency (Hz). 20000 = off. Makes things muffled. */
  highCut: number;
  /** The rest are 0 … 100 (%). 0 = off. */
  drive: number; // distortion: squashes the sound until it crunches
  crush: number; // bit crush: fewer "steps" of loudness, like old 8-bit consoles
  retro: number; // sample crush: fewer samples per second, the gritty "chiptune" fizz
  reverb: number; // echo of a big room
  wobble: number; // the slow pitch wobble of a worn-out tape
  crackle: number; // vinyl record hiss and pops
  echo: number; // repeats of the sound ("hello… hello…"). Only on the SFX Editor's sliders.
  /** Time between echoes, in milliseconds. */
  echoTime: number;
  /** Overall loudness change, in dB (-12 … +6). Handy when boosts get too loud. */
  output: number;
}

/** A saved, named set of settings. */
export interface EqPreset {
  id: string;
  name: string;
  builtIn: boolean; // came with the app (can't be renamed; can be updated/deleted, except Default)
  settings: EqSettings;
  edited?: boolean; // a built-in you've updated (its original is still in this file)
}

/** "No effect": every knob in its neutral spot. */
export const FLAT: EqSettings = {
  bands: BANDS.map(() => 0),
  lowCut: 20,
  highCut: 20000,
  drive: 0,
  crush: 0,
  retro: 0,
  reverb: 0,
  wobble: 0,
  crackle: 0,
  echo: 0,
  echoTime: 300,
  output: 0,
};

/** The names of the knobs that hold a number (everything but `bands`). */
export type EqKnob = Exclude<keyof EqSettings, "bands">;

/**
 * Describes one effect slider, so a page can draw them all from a list.
 * `K` is which knob names are allowed: the Equalizer's, or (for the
 * SFX Editor) its extra ones like "speed".
 */
export interface EffectControl<K extends string = EqKnob> {
  key: K;
  label: string;
  hint: string;
  min: number;
  max: number;
  step: number;
  /** "log" = the slider moves evenly through octaves (for Hz), not evenly through numbers. */
  scale?: "log";
  format: (value: number) => string;
}

export const percent = (v: number) => (v === 0 ? "Off" : `${Math.round(v)}%`);
const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v >= 10000 ? 0 : 1)} kHz` : `${Math.round(v)} Hz`);

export const EFFECT_CONTROLS: EffectControl[] = [
  { key: "lowCut", label: "Low cut", hint: "Removes bass. Turn up for a thin, tinny sound.", min: 20, max: 1500, step: 1, scale: "log", format: (v) => (v <= 20 ? "Off" : hz(v)) },
  { key: "highCut", label: "High cut", hint: "Removes treble. Turn down for a muffled sound.", min: 300, max: 20000, step: 1, scale: "log", format: (v) => (v >= 20000 ? "Off" : hz(v)) },
  { key: "drive", label: "Distortion", hint: "Squashes the sound until it crunches.", min: 0, max: 100, step: 1, format: percent },
  { key: "crush", label: "Bit crush", hint: "Fewer loudness steps, like an old game console.", min: 0, max: 100, step: 1, format: percent },
  { key: "retro", label: "Sample crush", hint: "The gritty, fizzy 'chiptune' sound.", min: 0, max: 100, step: 1, format: percent },
  { key: "reverb", label: "Reverb", hint: "The echo of a big room or hall.", min: 0, max: 100, step: 1, format: percent },
  { key: "wobble", label: "Tape wobble", hint: "The slow warble of a worn-out cassette.", min: 0, max: 100, step: 1, format: percent },
  { key: "crackle", label: "Vinyl crackle", hint: "Record hiss and pops.", min: 0, max: 100, step: 1, format: percent },
  { key: "output", label: "Output volume", hint: "Turn down if a preset is too loud.", min: -12, max: 6, step: 0.5, format: (v) => (v === 0 ? "0 dB" : `${v > 0 ? "+" : ""}${v} dB`) },
];

/**
 * Extra sliders only the SFX Editor shows. (They're part of EqSettings so the
 * shared effect chain can play them, but the music Equalizer leaves them out.)
 */
export const ECHO_CONTROLS: EffectControl[] = [
  { key: "echo", label: "Echo", hint: "Repeats the sound, quieter each time.", min: 0, max: 100, step: 1, format: percent },
  { key: "echoTime", label: "Echo delay", hint: "Short = slapback, long = canyon.", min: 40, max: 1200, step: 5, scale: "log", format: (v) => `${Math.round(v)} ms` },
];

/** Shortcut for writing presets: start flat, change only what's listed. */
function preset(id: string, name: string, changes: Partial<EqSettings>): EqPreset {
  return { id, name, builtIn: true, settings: { ...FLAT, ...changes } };
}

export const DEFAULT_PRESET = preset("default", "Default", {});

export const BUILT_IN_PRESETS: EqPreset[] = [
  DEFAULT_PRESET,
  preset("bass-boost", "Bass Boost", { bands: [7, 6.5, 5, 3, 1, 0, 0, 0, 0, 0], output: -3 }),
  preset("lofi", "Lofi", {
    // Warm and dusty: no deep bass or bright treble, a little grit, wobble and crackle.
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
  preset("distortion", "Distortion (8-bit)", {
    bands: [0, 1, 2, 2, 3, 3, 2, 1, 0, -2],
    drive: 45,
    crush: 78,
    retro: 45,
    output: -5,
  }),
  preset("vocal-boost", "Vocal Boost", { bands: [-3, -2, -1, 0, 2, 4, 4.5, 3, 1, 0] }),
  preset("treble-boost", "Treble Boost", { bands: [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], output: -2 }),
  preset("concert-hall", "Concert Hall", { bands: [2, 1.5, 0, 0, 0, 0, 0, 1, 2, 2], reverb: 55, output: -1 }),
  preset("am-radio", "AM Radio", {
    // An old kitchen radio: only the middle of the sound, slightly fuzzy.
    bands: [0, 0, 0, 2, 4, 5, 3, 0, 0, 0],
    lowCut: 450,
    highCut: 2800,
    drive: 28,
    crackle: 22,
  }),
  preset("underwater", "Underwater", { bands: [4, 4, 3, 0, 0, 0, 0, 0, 0, 0], highCut: 420, wobble: 55, reverb: 35, output: 2 }),
];

/** A deep copy, so editing the copy never changes the original preset. */
export function cloneSettings(s: EqSettings): EqSettings {
  return { ...s, bands: [...s.bands] };
}

/** Are two settings the same? (Used to show "Modified" after you move a slider.) */
export function sameSettings(a: EqSettings, b: EqSettings): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Settings loaded from disk might be from an older version of the app that
 * didn't have every knob. Fill any gaps from FLAT so nothing is missing.
 */
export function completeSettings(s: Partial<EqSettings> | undefined): EqSettings {
  const bands = BANDS.map((_, i) => s?.bands?.[i] ?? 0);
  return { ...FLAT, ...s, bands };
}
