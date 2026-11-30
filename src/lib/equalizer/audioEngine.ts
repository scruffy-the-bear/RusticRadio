// =====================================================================
//  audioEngine.ts — the music player's sound chain
// =====================================================================
//
// Sound flows from the player's <audio> element, through the effects,
// to the speakers:
//
//   <audio> → EffectChain (EQ, distortion, reverb … safety limiter)
//           → analyser (for the waveform picture)
//           → player volume → speakers
//
// The effects themselves live in effectChain.ts, so the SFX Editor can use
// exactly the same ones. This file only adds what the PLAYER needs on top.
//
// The player (src/lib/player/player.svelte.ts) creates ONE engine and keeps
// it forever; the Equalizer page just calls engine.apply(settings).

import { EffectChain } from "./effectChain";
import type { EqSettings } from "./eqSettings";

export class AudioEngine {
  readonly context: AudioContext;
  /** Gives the waveform picture its data. */
  readonly analyser: AnalyserNode;

  private chain: EffectChain;
  private volumeGain: GainNode;

  constructor(audio: HTMLAudioElement) {
    const ctx = new AudioContext();
    this.context = ctx;

    // createMediaElementSource takes over the <audio> element's sound:
    // from now on it only reaches the speakers through this chain.
    const source = ctx.createMediaElementSource(audio);
    this.chain = new EffectChain(ctx);
    this.analyser = new AnalyserNode(ctx, { fftSize: 2048, smoothingTimeConstant: 0.8 });
    this.volumeGain = new GainNode(ctx, { gain: 1 });

    source.connect(this.chain.input);
    this.chain.output.connect(this.analyser).connect(this.volumeGain).connect(ctx.destination);
  }

  /** The browser keeps sound paused until the user clicks something. Call on every play. */
  resume(): void {
    if (this.context.state === "suspended") this.context.resume().catch(() => {});
  }

  /** The player's volume slider (0 … 1). */
  setVolume(volume: number): void {
    this.volumeGain.gain.setTargetAtTime(volume, this.context.currentTime, 0.03);
  }

  /** Crackle is its own sound, so it must go quiet when the music is paused. */
  setPlaying(playing: boolean): void {
    this.chain.setPlaying(playing);
  }

  /** Turn every knob to match `s`. Cheap enough to call on every slider move. */
  apply(s: EqSettings): void {
    this.chain.apply(s);
  }
}
