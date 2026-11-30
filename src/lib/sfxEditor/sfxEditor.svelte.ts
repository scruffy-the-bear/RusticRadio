// =====================================================================
//  sfxEditor.svelte.ts — the SFX Editor's state and actions
// =====================================================================
//
// What the editor does, start to finish:
//   1. OPEN   a sound file (dragged in, picked, or "Edit in SFX Editor" from
//             the Sound Effects page). Rust reads the bytes; the browser
//             "decodes" them into samples (an AudioBuffer).
//   2. EDIT   with presets and sliders. The settings live in a PresetBank
//             (src/lib/presets/presetBank.svelte.ts), same as the Equalizer's.
//   3. PREVIEW plays the sound live through the same EffectChain the
//             Equalizer uses (src/lib/equalizer/effectChain.ts).
//   4. RENDER  a moment after you stop moving a slider, the finished sound is
//             worked out in the background (render.ts) and drawn as the
//             "after" picture.
//   5. EXPORT  saves that finished sound as a new .wav file. Your original
//             is never changed, and the new file can go straight into your
//             Sound Effects library.
//
// It lives in src/lib (not the page folder) because the Sound Effects page
// also uses it, for "Edit in SFX Editor".
//
// Presets are saved in sfx-editor.json, next to equalizer.json:
//   %APPDATA%\com.rusticradio.app\sfx-editor.json

import { open, save } from "@tauri-apps/plugin-dialog";
import { EffectChain } from "$lib/equalizer/effectChain";
import { PresetBank } from "$lib/presets/presetBank.svelte";
import { player } from "$lib/player/player.svelte";
import { sfxLibrary } from "$lib/sfx/sfxLibrary.svelte";
import * as api from "./api";
import { EDITOR_PRESETS, completeEditorSettings, type EditorKnob, type EditorSettings } from "./editorSettings";
import { renderEdit, reversed } from "./render";
import { encodeWav, type BitDepth } from "./wav";

/** File types the editor can open (the browser can decode these). */
export const EDITABLE_EXTENSIONS = ["wav", "mp3", "ogg", "opus", "flac", "m4a", "aac"];

/** Longer sounds still work, but skip the "after" picture (it'd be slow to work out). */
const MAX_PICTURE_SECONDS = 120;

/** How long to wait after the last slider move before working out the "after" picture. */
const RENDER_DELAY_MS = 250;

class SfxEditor {
  // ---- The open file ----
  /** Full path of the file being edited, or null when nothing is open. */
  path = $state<string | null>(null);
  /** The original sound, decoded. `$state.raw` = don't watch inside it (it's huge). */
  original = $state.raw<AudioBuffer | null>(null);
  /** The finished sound with all effects, for the "after" picture (and export). */
  edited = $state.raw<AudioBuffer | null>(null);

  // ---- Status ----
  loading = $state(false);
  rendering = $state(false);
  exporting = $state(false);
  message = $state<string | null>(null); // e.g. "Saved boom (reverb).wav"
  error = $state<string | null>(null);

  // ---- Preview ----
  playing = $state(false);
  /** How far into the edited sound the preview is, in seconds (for the playhead). */
  position = $state(0);
  /** Keep repeating the preview. */
  loop = $state(false);

  // ---- Export options ----
  /** Add the exported file to the Sound Effects library. */
  addToLibrary = $state(true);
  /** Save as 16-bit (smaller, works everywhere) or 24-bit (finer detail). See wav.ts. */
  bitDepth = $state<BitDepth>(16);

  /** The presets and the current knobs. */
  readonly presets = new PresetBank<EditorSettings>({
    file: "sfx-editor.json",
    builtIns: EDITOR_PRESETS,
    complete: completeEditorSettings,
    onChange: () => this.settingsChanged(),
    // Remember the 16/24-bit choice in the same file as the knobs.
    loadExtra: async (store) => {
      const saved = await store.get<number>("bitDepth");
      this.bitDepth = saved === 24 ? 24 : 16; // anything odd → the safe default
    },
    saveExtra: (store) => store.set("bitDepth", this.bitDepth),
  });

  /** The file name without its folder, e.g. "boom.wav". */
  fileName = $derived(this.path ? baseName(this.path) : "");

  // ---- Private: the live preview's sound chain ----
  private ctx: AudioContext | null = null;
  private chain: EffectChain | null = null;
  private fadeGain: GainNode | null = null;
  private volumeGain: GainNode | null = null;
  private node: AudioBufferSourceNode | null = null;
  private startedAt = 0;
  private reversedCopy: AudioBuffer | null = null;
  private lastReverse = false;

  // ---- Private: background rendering ----
  private renderTimer: ReturnType<typeof setTimeout> | null = null;
  private renderToken = 0; // bumps every time, so an old, slow render can't overwrite a newer one
  private renderedFor = ""; // the settings `edited` was made with
  private presetsLoaded = false;

  /** The knobs right now. */
  get settings(): EditorSettings {
    return this.presets.settings;
  }

  /** Load the saved presets (once). The page calls this when it opens. */
  async init(): Promise<void> {
    if (this.presetsLoaded) return;
    this.presetsLoaded = true;
    await this.presets.load();
  }

  // =================================================================
  //  Opening a file
  // =================================================================

  /** Opens a "choose a file" window. */
  async pickFile(): Promise<void> {
    const path = await open({
      title: "Choose a sound to edit",
      filters: [{ name: "Audio", extensions: EDITABLE_EXTENSIONS }],
    });
    if (typeof path === "string") await this.open(path);
  }

  /** Loads a sound file into the editor. */
  async open(path: string): Promise<void> {
    if (!isEditable(path)) {
      this.error = `"${baseName(path)}" can't be opened here. Try a WAV, MP3, OGG, FLAC or M4A file.`;
      return;
    }
    this.stop();
    this.loading = true;
    this.error = null;
    this.message = null;
    try {
      const bytes = await api.readFile(path);
      // "Decoding" turns the file's compressed bytes (MP3 …) into plain samples.
      const buffer = await this.audio().decodeAudioData(bytes);
      this.path = path;
      this.original = buffer;
      this.reversedCopy = null;
      this.edited = null;
      this.renderedFor = "";
      this.position = 0;
      this.scheduleRender(0);
    } catch (err) {
      this.error = `Couldn't open "${baseName(path)}": ${err}`;
    }
    this.loading = false;
  }

  /** Close the file (the original on disk is untouched, of course). */
  close(): void {
    this.stop();
    this.path = null;
    this.original = null;
    this.edited = null;
    this.reversedCopy = null;
    this.message = null;
    this.error = null;
  }

  // =================================================================
  //  Knobs
  // =================================================================

  setBand(index: number, gain: number): void {
    this.presets.edit((s) => (s.bands[index] = gain));
  }

  setKnob(key: EditorKnob, value: number): void {
    this.presets.edit((s) => (s[key] = value));
  }

  setReverse(on: boolean): void {
    this.presets.edit((s) => (s.reverse = on));
  }

  /** Called by the PresetBank whenever any knob changes (or a preset is picked). */
  private settingsChanged(): void {
    const s = this.settings;
    // The live preview follows the knobs straight away …
    this.chain?.apply($state.snapshot(s));
    if (this.node) this.node.playbackRate.value = s.speed / 100;
    // … except "reverse", which needs a different sound, so start over.
    if (s.reverse !== this.lastReverse) {
      this.lastReverse = s.reverse;
      if (this.playing) this.play();
    }
    this.message = null;
    this.scheduleRender(RENDER_DELAY_MS);
  }

  // =================================================================
  //  Preview
  // =================================================================

  /** The audio context for the preview, plus its effect chain, made the first time. */
  private audio(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    this.chain = new EffectChain(ctx);
    this.fadeGain = new GainNode(ctx);
    this.volumeGain = new GainNode(ctx);
    //  sound → fades → effects → volume → speakers
    this.fadeGain.connect(this.chain.input);
    this.chain.output.connect(this.volumeGain).connect(ctx.destination);
    this.chain.apply($state.snapshot(this.settings));
    this.ctx = ctx;
    return ctx;
  }

  /** The sound to play: the original, or a backwards copy of it. */
  private source(): AudioBuffer | null {
    if (!this.original) return null;
    if (!this.settings.reverse) return this.original;
    this.reversedCopy ??= reversed(this.original); // ??= means "make it only if we don't have it yet"
    return this.reversedCopy;
  }

  togglePlay(): void {
    if (this.playing) this.stop();
    else this.play();
  }

  /** Play the sound through the effects, from the start. */
  play(): void {
    const source = this.source();
    if (!source) return;
    const ctx = this.audio();
    ctx.resume();
    this.stopNode();
    // Pause the music player, so the two don't play over each other.
    if (player.playing) player.toggle();

    const s = this.settings;
    const rate = s.speed / 100;
    const now = ctx.currentTime;
    const length = source.duration / rate;

    // Fades are done by turning a volume knob up/down at the right moments.
    const fade = this.fadeGain!.gain;
    fade.cancelScheduledValues(now);
    fade.setValueAtTime(s.fadeIn > 0 ? 0 : 1, now);
    if (s.fadeIn > 0) fade.linearRampToValueAtTime(1, now + Math.min(s.fadeIn, length));
    if (s.fadeOut > 0 && !this.loop) {
      fade.setValueAtTime(1, now + Math.max(0, length - s.fadeOut));
      fade.linearRampToValueAtTime(0, now + length);
    }
    this.volumeGain!.gain.value = player.volume; // same loudness as the player's volume slider

    const node = new AudioBufferSourceNode(ctx, { buffer: source, playbackRate: rate, loop: this.loop });
    node.connect(this.fadeGain!);
    node.onended = () => {
      // Only if it's still the current one (not one we replaced).
      if (this.node === node) this.finished();
    };
    node.start();
    this.node = node;
    this.startedAt = now;
    this.playing = true;
    this.chain!.setPlaying(true);
    this.lastReverse = s.reverse;
    this.trackPosition();
  }

  /** Stop the preview. */
  stop(): void {
    this.stopNode();
    this.finished();
  }

  private stopNode(): void {
    if (!this.node) return;
    this.node.onended = null;
    try {
      this.node.stop();
    } catch {
      // It had already stopped by itself.
    }
    this.node = null;
  }

  private finished(): void {
    this.node = null;
    this.playing = false;
    this.position = 0;
    this.chain?.setPlaying(false);
  }

  /** Moves the playhead along while playing, about 60 times a second. */
  private trackPosition(): void {
    const step = () => {
      if (!this.playing || !this.ctx || !this.original) return;
      const elapsed = (this.ctx.currentTime - this.startedAt) * (this.settings.speed / 100); // seconds of the source
      const sourceLength = this.original.duration;
      // Where that is in the finished sound (which runs at the new speed).
      const atSource = this.loop ? elapsed % sourceLength : Math.min(elapsed, sourceLength);
      this.position = atSource / (this.settings.speed / 100);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // =================================================================
  //  The finished sound ("after" picture + export)
  // =================================================================

  /** Work out the finished sound after `delay` ms, unless the knobs move again first. */
  private scheduleRender(delay: number): void {
    if (this.renderTimer) clearTimeout(this.renderTimer);
    if (!this.original || this.original.duration > MAX_PICTURE_SECONDS) {
      this.edited = null;
      return;
    }
    this.renderTimer = setTimeout(() => this.renderNow(), delay);
  }

  private async renderNow(): Promise<AudioBuffer | null> {
    const source = this.source();
    if (!source) return null;
    const settings = $state.snapshot(this.settings) as EditorSettings;
    const key = JSON.stringify(settings);
    const token = ++this.renderToken;
    this.rendering = true;
    try {
      const result = await renderEdit(source, settings);
      // A newer render started while this one was working? Then this one is out of date.
      if (token !== this.renderToken) return result;
      this.edited = result;
      this.renderedFor = key;
      return result;
    } catch (err) {
      this.error = `Couldn't apply the effects: ${err}`;
      return null;
    } finally {
      if (token === this.renderToken) this.rendering = false;
    }
  }

  /** The 16/24-bit buttons next to "Save as WAV…". */
  setBitDepth(bits: BitDepth): void {
    this.bitDepth = bits;
    this.presets.save(); // remembered for next time
  }

  /** Save the edited sound as a new WAV file. */
  async exportWav(): Promise<void> {
    if (!this.path || !this.original) return;
    const target = await save({
      title: "Save the edited sound",
      defaultPath: this.suggestedPath(),
      filters: [{ name: "WAV audio", extensions: ["wav"] }],
    });
    if (!target) return; // cancelled
    const path = /\.wav$/i.test(target) ? target : `${target}.wav`;

    this.exporting = true;
    this.error = null;
    this.message = null;
    try {
      // Re-use the "after" sound if it was made with exactly these settings.
      const upToDate = this.edited && this.renderedFor === JSON.stringify($state.snapshot(this.settings));
      const finished = upToDate ? this.edited! : await this.renderNow();
      if (!finished) throw new Error("the effects couldn't be applied");
      await api.saveWav(path, encodeWav(finished, this.bitDepth), this.path);
      if (this.addToLibrary) {
        await sfxLibrary.importPaths([path], null);
        this.message = `Saved "${baseName(path)}" and added it to your Sound Effects.`;
      } else {
        this.message = `Saved "${baseName(path)}".`;
      }
    } catch (err) {
      this.error = `Couldn't save: ${err}`;
    }
    this.exporting = false;
  }

  /** "C:\SFX\boom.wav" → "C:\SFX\boom (Big Hall).wav" (or "(edited)" if the sliders were moved). */
  private suggestedPath(): string {
    const path = this.path!;
    const cut = Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/"));
    const folder = path.slice(0, cut + 1);
    const stem = baseName(path).replace(/\.[^.]+$/, "");
    const label = this.presets.modified ? "edited" : this.presets.activePreset.name;
    // Characters Windows doesn't allow in file names.
    const safe = label.replace(/[<>:"/\\|?*]/g, "");
    return `${folder}${stem} (${safe}).wav`;
  }
}

/** "C:\SFX\boom.wav" → "boom.wav" */
function baseName(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

/** Can the editor open this file type? */
export function isEditable(path: string): boolean {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return EDITABLE_EXTENSIONS.includes(ext);
}

export const sfxEditor = new SfxEditor();
