// =====================================================================
//  wav.ts — turns a finished sound into the bytes of a .wav file
// =====================================================================
//
// A WAV file is about the simplest audio format there is:
//   * a 44-byte "header" saying how to read the rest (channels, sample rate …)
//   * then every sample, one after another, as a whole number
//
// The browser keeps sound as decimals between −1 and 1. A WAV file stores
// whole numbers, so each sample is multiplied up and rounded:
//   * 16-bit: numbers between −32768 and 32767 (2 bytes each).
//     What CDs use; every video editor (DaVinci, Premiere …) reads it.
//   * 24-bit: numbers between −8388608 and 8388607 (3 bytes each).
//     Finer steps, so quiet tails (reverb fading out) stay smoother.
//     The usual choice for film/video work. Files are 1.5× as big.
// Stereo samples alternate: left, right, left, right …

/** The two sample sizes we can save. */
export type BitDepth = 16 | 24;

export function encodeWav(buffer: AudioBuffer, bitDepth: BitDepth = 16): Uint8Array<ArrayBuffer> {
  const channels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const bytesPerSample = bitDepth / 8; // 2 or 3
  const dataSize = buffer.length * channels * bytesPerSample;
  // The biggest whole number that fits: 32767 for 16-bit, 8388607 for 24-bit.
  // (`**` means "to the power of": 2 ** 15 = 32768.)
  const max = 2 ** (bitDepth - 1) - 1;

  const bytes = new ArrayBuffer(44 + dataSize);
  // A DataView lets us write numbers into raw bytes. `true` = "little-endian",
  // the byte order WAV files use (smallest byte first).
  const view = new DataView(bytes);
  const text = (offset: number, s: string) => [...s].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)));

  // ---- The header ----
  text(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true); // size of everything after this point
  text(8, "WAVE");
  text(12, "fmt ");
  view.setUint32(16, 16, true); // size of the format block
  view.setUint16(20, 1, true); // format 1 = plain PCM (uncompressed)
  view.setUint16(22, channels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * channels * bytesPerSample, true); // bytes per second
  view.setUint16(32, channels * bytesPerSample, true); // bytes per "frame" (one sample of every channel)
  view.setUint16(34, bitDepth, true); // bits per sample
  text(36, "data");
  view.setUint32(40, dataSize, true);

  // ---- The samples ----
  const data = Array.from({ length: channels }, (_, ch) => buffer.getChannelData(ch));
  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < channels; ch++) {
      const sample = Math.max(-1, Math.min(1, data[ch][i])); // keep it in range, or it wraps around and crackles
      const value = Math.round(sample * max);
      if (bitDepth === 16) {
        view.setInt16(offset, value, true);
      } else {
        // There's no "setInt24", so write the 3 bytes by hand, smallest first.
        // `& 0xff` keeps just the lowest byte; `>> 8` shifts the next byte down.
        // (Negative numbers come out right too: JavaScript's >> keeps the sign.)
        view.setUint8(offset, value & 0xff);
        view.setUint8(offset + 1, (value >> 8) & 0xff);
        view.setUint8(offset + 2, (value >> 16) & 0xff);
      }
      offset += bytesPerSample;
    }
  }
  return new Uint8Array(bytes);
}
