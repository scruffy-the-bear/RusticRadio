// =====================================================================
//  render.ts — runs a sound through the effects and gives back the result
// =====================================================================
//
// Playing through effects (the live preview) only sends the result to the
// speakers. To SAVE the result we need it as data, so we use an
// "OfflineAudioContext": the same Web Audio sound studio, but instead of
// playing in real time it runs as fast as the computer can and hands back
// the finished sound as an AudioBuffer (a block of samples in memory).
//
// Steps:
//   1. reverse the sound if asked
//   2. play it through the same EffectChain the Equalizer uses, at the
//      chosen speed, leaving room at the end for echo/reverb to ring out
//   3. cut off the silent part of that extra room
//   4. apply the fade in / fade out
//
// The SFX Editor uses this to draw the "after" picture and to export.

import { EffectChain, tailSeconds } from "$lib/equalizer/effectChain";
import type { EditorSettings } from "./editorSettings";

/** Below this loudness counts as silence when trimming the end (about −66 dB). */
const SILENCE = 0.0005;

/** A backwards copy of a sound. */
export function reversed(buffer: AudioBuffer): AudioBuffer {
  const copy = new AudioBuffer({ length: buffer.length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch).slice(); // .slice() = a copy, so the original isn't flipped
    data.reverse();
    copy.copyToChannel(data, ch);
  }
  return copy;
}

/**
 * Runs `source` (already reversed if needed) through the effects.
 * Always returns stereo, because reverb and echo spread the sound out.
 */
export async function renderEdit(source: AudioBuffer, s: EditorSettings): Promise<AudioBuffer> {
  const rate = s.speed / 100;
  const sampleRate = source.sampleRate;
  const bodySeconds = source.duration / rate; // speeding up makes it shorter
  const length = Math.max(1, Math.ceil((bodySeconds + tailSeconds(s)) * sampleRate));

  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length, sampleRate });
  const chain = new EffectChain(ctx, { instant: true });
  await chain.ready; // the bit crusher must be loaded before we start
  chain.setPlaying(true);
  chain.apply(s);
  chain.stopCrackleAt(bodySeconds); // crackle stops when the sound does, not during the echo

  const player = new AudioBufferSourceNode(ctx, { buffer: source, playbackRate: rate });
  player.connect(chain.input);
  chain.output.connect(ctx.destination);
  player.start(0);

  const rendered = await ctx.startRendering();
  const trimmed = trimTail(rendered, Math.floor(bodySeconds * sampleRate));
  applyFades(trimmed, s.fadeIn, s.fadeOut);
  return trimmed;
}

/**
 * Cuts off the silence at the end, but only inside the extra room added
 * for echo/reverb (index `bodyEnd` onwards). If the original sound itself
 * ends with silence, that's left alone.
 */
function trimTail(buffer: AudioBuffer, bodyEnd: number): AudioBuffer {
  let last = Math.min(bodyEnd, buffer.length - 1);
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = data.length - 1; i > last; i--) {
      if (Math.abs(data[i]) > SILENCE) {
        last = i;
        break;
      }
    }
  }
  // Keep a twentieth of a second after the last sound, so it doesn't end abruptly.
  const length = Math.min(buffer.length, last + 1 + Math.floor(buffer.sampleRate * 0.05));
  if (length === buffer.length) return buffer;

  const out = new AudioBuffer({ length, numberOfChannels: buffer.numberOfChannels, sampleRate: buffer.sampleRate });
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    out.copyToChannel(buffer.getChannelData(ch).subarray(0, length), ch);
  }
  return out;
}

/** Turns the volume smoothly up at the start and down at the end (changes `buffer` in place). */
function applyFades(buffer: AudioBuffer, fadeIn: number, fadeOut: number): void {
  const inLength = Math.min(buffer.length, Math.floor(fadeIn * buffer.sampleRate));
  const outLength = Math.min(buffer.length, Math.floor(fadeOut * buffer.sampleRate));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < inLength; i++) data[i] *= i / inLength;
    for (let i = 0; i < outLength; i++) data[data.length - 1 - i] *= i / outLength;
  }
}

/**
 * Shrinks a sound down to `width` columns for drawing: for each column,
 * the loudest point (0 … 1) among the samples that fall in it.
 */
export function peaks(buffer: AudioBuffer, width: number): Float32Array {
  const out = new Float32Array(width);
  const perColumn = Math.max(1, Math.floor(buffer.length / width));
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let x = 0; x < width; x++) {
      let max = out[x];
      const start = Math.floor((x * buffer.length) / width);
      for (let i = start; i < start + perColumn && i < data.length; i++) {
        const v = Math.abs(data[i]);
        if (v > max) max = v;
      }
      out[x] = max;
    }
  }
  return out;
}
