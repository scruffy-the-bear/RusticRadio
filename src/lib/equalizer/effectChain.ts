// =====================================================================
//  effectChain.ts — the chain of EQ + effect "pedals", ready to plug in anywhere
// =====================================================================
//
// Browsers have a built-in sound studio called the Web Audio API. You make
// "nodes" (little effect boxes) and plug them into each other like guitar
// pedals. This class builds the whole row of pedals once:
//
//   input → low cut → high cut → 10 EQ bands → distortion → crusher
//         → tape wobble → echo → reverb (dry + wet) → output volume ─┐
//                                        vinyl crackle (mixed in) ─┤
//                                                                  ▼
//                                 safety limiter (ear protection) = output
//
// Plug any sound into `chain.input`, and take the result from `chain.output`.
// It's used in three places:
//   * the music player   (audioEngine.ts: the <audio> element goes in)
//   * the SFX Editor's live preview   (a loaded sound file goes in)
//   * the SFX Editor's export: an "offline" context, which runs the same
//     chain as fast as the computer can and gives back the finished sound
//
// The SAFETY LIMITER: however many boosts are stacked up, it stops the
// sound from going past a fixed ceiling, by turning down just the loud
// moments instantly. So no preset or slider can suddenly blast your ears.
//
// Every box is always connected. "Off" just means its setting is neutral
// (a 0 dB band, a 20 kHz high cut ...), so switching presets never clicks or
// cuts the sound out.

import { BANDS, type EqSettings } from "./eqSettings";

/** How quickly knobs glide to a new value, in seconds. Avoids clicks when dragging sliders. */
const GLIDE = 0.03;

/** How long the made-up reverb room rings for, in seconds. */
export const REVERB_SECONDS = 2.5;

/**
 * The bit crusher runs as an "AudioWorklet": a tiny program that changes the
 * sound sample by sample, on the browser's audio thread. It does two things:
 *   bits — rounds every sample to fewer loudness levels (8-bit = 256 levels)
 *   hold — repeats each sample a few times, which lowers the sample rate
 * Written as text here, then loaded from a Blob (an in-memory file).
 */
const CRUSHER_CODE = `
class Crusher extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "bits", defaultValue: 16, minValue: 1, maxValue: 16 },
      { name: "hold", defaultValue: 1, minValue: 1, maxValue: 64 },
    ];
  }
  constructor() { super(); this.held = []; this.count = 0; }
  process(inputs, outputs, params) {
    const input = inputs[0], output = outputs[0];
    const bits = params.bits[0], hold = Math.max(1, Math.round(params.hold[0]));
    const step = bits >= 16 ? 0 : Math.pow(0.5, bits - 1);
    let count = this.count;
    for (let ch = 0; ch < output.length; ch++) {
      const inp = input[ch], out = output[ch];
      if (!inp) continue;
      let c = this.count, h = this.held[ch] || 0;
      for (let i = 0; i < out.length; i++) {
        if (c % hold === 0) h = step ? Math.round(inp[i] / step) * step : inp[i];
        out[i] = h;
        c++;
      }
      this.held[ch] = h;
      count = c;
    }
    this.count = count % 1000000;
    return true;
  }
}
registerProcessor("crusher", Crusher);
`;

export interface ChainOptions {
  /**
   * true = knobs jump straight to their value instead of gliding.
   * Used for the offline export, which must sound right from the very first sample.
   */
  instant?: boolean;
}

export class EffectChain {
  /** Plug sound into this. */
  readonly input: GainNode;
  /** The finished sound comes out of this (the safety limiter). */
  readonly output: DynamicsCompressorNode;
  /** Resolves once the bit crusher has loaded. The export waits for it. */
  readonly ready: Promise<void>;

  private ctx: BaseAudioContext;
  private instant: boolean;
  private lowCut: BiquadFilterNode;
  private highCut: BiquadFilterNode;
  private bands: BiquadFilterNode[];
  private shaper: WaveShaperNode;
  private crusherSlot: GainNode; // where the crusher gets plugged in once it has loaded
  private crusher: AudioWorkletNode | null = null;
  private wobbleDelay: DelayNode;
  private wobbleDepth: GainNode;
  private echoDelay: DelayNode;
  private echoFeedback: GainNode;
  private echoWet: GainNode;
  private dry: GainNode;
  private wet: GainNode;
  private outputGain: GainNode;
  private crackleGain: GainNode;

  private settings: EqSettings | null = null;
  private playing = false;
  private lastDrive = -1; // the distortion curve is only rebuilt when this changes

  /** `ctx` can be a normal AudioContext (live sound) or an OfflineAudioContext (export). */
  constructor(ctx: BaseAudioContext, options: ChainOptions = {}) {
    this.ctx = ctx;
    this.instant = options.instant ?? false;

    // ---- Make every box ----
    this.input = new GainNode(ctx);

    // "Biquad filters" are the classic EQ building block.
    this.lowCut = new BiquadFilterNode(ctx, { type: "highpass", frequency: 20, Q: 0.7 }); // lets highs pass = cuts lows
    this.highCut = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 20000, Q: 0.7 });
    this.bands = BANDS.map((frequency, i) => {
      // The lowest band is a "shelf" (boosts everything below it), the highest
      // likewise for everything above it; the ones between are "peaks".
      const type: BiquadFilterType = i === 0 ? "lowshelf" : i === BANDS.length - 1 ? "highshelf" : "peaking";
      return new BiquadFilterNode(ctx, { type, frequency, Q: 1.1, gain: 0 });
    });

    // A WaveShaper bends the sound wave through a curve: a gentle S-curve = distortion.
    this.shaper = new WaveShaperNode(ctx, { oversample: "4x" });
    this.crusherSlot = new GainNode(ctx);

    // Tape wobble: a tiny delay whose length is gently swung back and forth by a
    // slow "LFO" (low-frequency oscillator). A changing delay bends the pitch.
    this.wobbleDelay = new DelayNode(ctx, { delayTime: 0.012, maxDelayTime: 0.05 });
    const lfo = new OscillatorNode(ctx, { frequency: 0.6 });
    this.wobbleDepth = new GainNode(ctx, { gain: 0 });
    lfo.connect(this.wobbleDepth).connect(this.wobbleDelay.delayTime);
    lfo.start();

    // Echo: a delay that feeds back into itself, so each repeat is a bit
    // quieter than the last ("hello… hello… hello…").
    this.echoDelay = new DelayNode(ctx, { delayTime: 0.3, maxDelayTime: 1.5 });
    this.echoFeedback = new GainNode(ctx, { gain: 0 });
    this.echoWet = new GainNode(ctx, { gain: 0 });
    const echoBus = new GainNode(ctx); // the original + its echoes, mixed

    // Reverb: a "convolver" makes sound echo like the room recorded in its
    // impulse. We make up a room: a burst of noise that fades out.
    const convolver = new ConvolverNode(ctx, { buffer: makeRoom(ctx, REVERB_SECONDS) });
    this.dry = new GainNode(ctx, { gain: 1 });
    this.wet = new GainNode(ctx, { gain: 0 });

    this.outputGain = new GainNode(ctx, { gain: 1 });

    // Vinyl crackle: a made-up loop of hiss and pops, mixed in at the end.
    const crackle = new AudioBufferSourceNode(ctx, { buffer: makeCrackle(ctx), loop: true });
    this.crackleGain = new GainNode(ctx, { gain: 0 });
    crackle.connect(this.crackleGain);
    crackle.start();

    // A "compressor" set up as a limiter: anything louder than −1 dB gets
    // squashed hard (ratio 20:1) within 2 milliseconds.
    this.output = new DynamicsCompressorNode(ctx, { threshold: -1, knee: 0, ratio: 20, attack: 0.002, release: 0.2 });

    // ---- Plug them together, in order ----
    let last: AudioNode = this.input;
    for (const node of [this.lowCut, this.highCut, ...this.bands, this.shaper, this.crusherSlot, this.wobbleDelay]) {
      last.connect(node);
      last = node;
    }
    last.connect(echoBus);
    last.connect(this.echoDelay);
    this.echoDelay.connect(this.echoWet).connect(echoBus);
    this.echoDelay.connect(this.echoFeedback).connect(this.echoDelay); // the loop
    echoBus.connect(this.dry).connect(this.outputGain);
    echoBus.connect(convolver).connect(this.wet).connect(this.outputGain);
    this.outputGain.connect(this.output);
    this.crackleGain.connect(this.output);

    this.ready = this.loadCrusher();
  }

  /** Loads the crusher program, then plugs it in between distortion and wobble. */
  private async loadCrusher(): Promise<void> {
    try {
      const url = URL.createObjectURL(new Blob([CRUSHER_CODE], { type: "text/javascript" }));
      await this.ctx.audioWorklet.addModule(url);
      URL.revokeObjectURL(url);
      const crusher = new AudioWorkletNode(this.ctx, "crusher", { outputChannelCount: [2] });
      this.shaper.disconnect();
      this.shaper.connect(crusher).connect(this.crusherSlot);
      this.crusher = crusher;
      if (this.settings) this.apply(this.settings); // set it to the current knobs
    } catch (e) {
      // Without it everything else still works; only the two crush knobs do nothing.
      console.warn("Bit crusher unavailable:", e);
    }
  }

  /** Crackle is its own sound, so it must go quiet when nothing is playing. */
  setPlaying(playing: boolean): void {
    this.playing = playing;
    if (this.settings) this.set(this.crackleGain.gain, this.crackleLevel(this.settings));
  }

  /** Export only: silence the crackle from `time` (seconds) on, when the sound itself ends. */
  stopCrackleAt(time: number): void {
    this.crackleGain.gain.setValueAtTime(0, time);
  }

  /** Turn every knob to match `s`. Cheap enough to call on every slider move. */
  apply(s: EqSettings): void {
    this.settings = s;
    this.set(this.lowCut.frequency, s.lowCut);
    this.set(this.highCut.frequency, s.highCut);
    this.bands.forEach((band, i) => this.set(band.gain, s.bands[i] ?? 0));

    if (s.drive !== this.lastDrive) {
      this.lastDrive = s.drive;
      // `null` = no curve = sound passes untouched.
      this.shaper.curve = s.drive > 0 ? makeDriveCurve(s.drive / 100) : null;
    }

    if (this.crusher) {
      // crush 0% → 16 bits (clean) … 100% → 3 bits (very crunchy)
      this.crusher.parameters.get("bits")?.setValueAtTime(16 - (s.crush / 100) * 13, this.ctx.currentTime);
      // retro 0% → every sample kept … 100% → each sample repeated 16 times
      this.crusher.parameters.get("hold")?.setValueAtTime(1 + Math.round((s.retro / 100) * 15), this.ctx.currentTime);
    }

    this.set(this.wobbleDepth.gain, (s.wobble / 100) * 0.004); // up to ±4 ms of swing
    const echo = echoLevels(s);
    this.set(this.echoDelay.delayTime, echo.delay);
    this.set(this.echoFeedback.gain, echo.feedback);
    this.set(this.echoWet.gain, echo.wet);
    this.set(this.wet.gain, (s.reverb / 100) * 0.9);
    this.set(this.dry.gain, 1 - (s.reverb / 100) * 0.45); // keep the total loudness roughly even
    this.set(this.outputGain.gain, Math.pow(10, s.output / 20)); // dB → a multiplier
    this.set(this.crackleGain.gain, this.crackleLevel(s));
  }

  private crackleLevel(s: EqSettings): number {
    return this.playing ? (s.crackle / 100) * 0.12 : 0;
  }

  /** Turn a knob: glide there smoothly (jumps make clicks), or jump straight there for the export. */
  private set(param: AudioParam, value: number): void {
    if (this.instant) param.setValueAtTime(value, this.ctx.currentTime);
    else param.setTargetAtTime(value, this.ctx.currentTime, GLIDE);
  }
}

/** The echo knobs as the numbers the boxes need. */
export function echoLevels(s: EqSettings): { delay: number; feedback: number; wet: number } {
  const amount = s.echo / 100;
  return {
    delay: s.echoTime / 1000, // milliseconds → seconds
    feedback: amount * 0.6, // how much of each repeat comes back again
    wet: amount * 0.7, // how loud the repeats are
  };
}

/**
 * How long the sound keeps going after it ends, because of echo and reverb.
 * The export makes the file this much longer so nothing gets cut off.
 */
export function tailSeconds(s: EqSettings): number {
  let tail = 0;
  if (s.reverb > 0) tail = REVERB_SECONDS;
  const { delay, feedback, wet } = echoLevels(s);
  if (wet > 0) {
    // Each repeat is `feedback` times the last. How many until it's inaudible (0.1%)?
    const repeats = feedback > 0.01 ? Math.log(0.001 / wet) / Math.log(feedback) : 1;
    tail = Math.max(tail, Math.min(8, (repeats + 1) * delay));
  }
  return tail;
}

// ---------------------------------------------------------------------
//  Sound-making helpers
// ---------------------------------------------------------------------

/**
 * The distortion curve. Input loudness (−1 … 1) goes in, squashed loudness
 * comes out. The higher `amount`, the harder loud parts get flattened,
 * which is what makes the "crunch".
 */
function makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
  const k = amount * 60;
  const curve = new Float32Array(1024);
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1; // −1 … 1
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

/** A pretend room for the reverb: stereo noise that fades away. */
function makeRoom(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      const fade = Math.pow(1 - i / length, 3); // fades quickly at first, then slowly
      data[i] = (Math.random() * 2 - 1) * fade;
    }
  }
  return buffer;
}

/** Four seconds of record noise: soft hiss plus random pops and clicks. */
function makeCrackle(ctx: BaseAudioContext): AudioBuffer {
  const length = ctx.sampleRate * 4;
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let smooth = 0;
    for (let i = 0; i < length; i++) {
      // Hiss: random noise, smoothed so it sounds warm rather than harsh.
      smooth = smooth * 0.92 + (Math.random() * 2 - 1) * 0.08;
      data[i] = smooth * 0.35;
    }
    // Pops: a few sharp, quickly fading spikes in random places.
    for (let n = 0; n < 40; n++) {
      const at = Math.floor(Math.random() * (length - 200));
      const size = (Math.random() * 0.8 + 0.2) * (Math.random() < 0.5 ? -1 : 1);
      for (let j = 0; j < 120; j++) data[at + j] += size * Math.exp(-j / 12);
    }
  }
  return buffer;
}
