// =====================================================================
//  gif.mjs — a tiny drawing pad that can save animated GIFs
// =====================================================================
//
// Used by make-gifs.mjs. Usage:
//
//     const g = new Gif(32, 16, 200);        // width, height, milliseconds per frame
//     g.frame((f) => f.rect(0, 0, 8, 8, "#ff0000"));
//     g.frame((f) => f.rect(8, 0, 8, 8, "#ff0000"));
//     g.save("box.gif");
//
// A GIF stores a short list of colors (the "palette", at most 256), and then
// every pixel as a number: "I'm color 3". Color 0 is our see-through one.

import fs from "node:fs";
import { PIXEL_FONT } from "./pixelFont.mjs";

class Frame {
  constructor(gif) {
    this.gif = gif;
    this.w = gif.w;
    this.h = gif.h;
    this.pixels = new Uint8Array(this.w * this.h); // all 0 = see-through
  }
  /** One pixel. With `wrap`, going off one side comes back on the other (for tiles). */
  dot(x, y, color, wrap = this.gif.wrap) {
    x = Math.round(x);
    y = Math.round(y);
    if (wrap) {
      x = ((x % this.w) + this.w) % this.w;
      y = ((y % this.h) + this.h) % this.h;
    }
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.pixels[y * this.w + x] = this.gif.color(color);
  }
  rect(x, y, w, h, color) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.dot(x + i, y + j, color);
  }
  fill(color) {
    this.pixels.fill(this.gif.color(color));
  }
  /** Filled circle / oval. */
  disc(cx, cy, rx, color, ry = rx) {
    for (let y = -Math.ceil(ry); y <= ry; y++)
      for (let x = -Math.ceil(rx); x <= rx; x++)
        if ((x / (rx + 0.3)) ** 2 + (y / (ry + 0.3)) ** 2 <= 1) this.dot(cx + x, cy + y, color);
  }
  /** Part of a circle's outline. Angles in degrees, 0 = right, 90 = down. */
  arc(cx, cy, r, from, to, color, thick = 1) {
    for (let a = from; a <= to; a += 20 / r)
      for (let t = 0; t < thick; t++) this.dot(cx + Math.cos((a * Math.PI) / 180) * (r + t), cy + Math.sin((a * Math.PI) / 180) * (r + t), color);
  }
  line(x1, y1, x2, y2, color, thick = 1) {
    const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1), 1);
    for (let i = 0; i <= steps; i++) this.rect(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps, thick, thick, color);
  }
  /** Filled shape from a list of corners [[x, y], ...]. */
  poly(points, color) {
    for (let y = 0; y < this.h; y++)
      for (let x = 0; x < this.w; x++) {
        let inside = false;
        for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
          const [xi, yi] = points[i];
          const [xj, yj] = points[j];
          if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        if (inside) this.dot(x, y, color);
      }
  }
  /** A star-shaped burst. */
  burst(cx, cy, spikes, outer, inner, color, turn = 0) {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = turn + (i / (spikes * 2)) * Math.PI * 2;
      const r = i % 2 ? inner : outer;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    this.poly(pts, color);
  }
  /** Tiny 5x7 writing. Returns the width, so you can center it. */
  text(str, x, y, color, spacing = 6) {
    for (const ch of str) {
      const columns = PIXEL_FONT[ch] ?? PIXEL_FONT["?"];
      columns.forEach((bits, cx) => {
        for (let row = 0; row < 8; row++) if (bits & (1 << row)) this.dot(x + cx, y + row, color);
      });
      x += spacing;
    }
  }
  /** Writing with an outline around it, so it shows up on anything. */
  outlined(str, x, y, color, outline, spacing = 6) {
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1], [1, -1], [-1, 1]]) this.text(str, x + dx, y + dy, outline, spacing);
    this.text(str, x, y, color, spacing);
  }
}

export class Gif {
  constructor(w, h, delay, { wrap = false } = {}) {
    this.w = w;
    this.h = h;
    this.delay = delay;
    this.wrap = wrap;
    this.palette = ["#000000"]; // number 0, see-through
    this.frames = [];
  }
  /** The palette number of a color like "#ff8800" (added the first time it's used). */
  color(hex) {
    if (hex === null) return 0;
    let i = this.palette.indexOf(hex, 1);
    if (i === -1) i = this.palette.push(hex) - 1;
    if (i > 255) throw new Error("A GIF can only have 256 colors");
    return i;
  }
  frame(draw) {
    const f = new Frame(this);
    draw(f);
    this.frames.push(f);
    return this;
  }

  save(path) {
    const bits = Math.max(2, Math.ceil(Math.log2(this.palette.length)));
    const out = [];
    const word = (n) => out.push(n & 255, n >> 8);
    out.push(...Buffer.from("GIF89a"));
    word(this.w);
    word(this.h);
    out.push(0x80 | (bits - 1), 0, 0);
    for (let i = 0; i < 1 << bits; i++) {
      const hex = this.palette[i] ?? "#000000";
      out.push(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
    }
    // "Loop forever"
    out.push(0x21, 0xff, 11, ...Buffer.from("NETSCAPE2.0"), 3, 1, 0, 0, 0);
    for (const f of this.frames) {
      out.push(0x21, 0xf9, 4, (2 << 2) | 1); // clear between frames; color 0 is see-through
      word(Math.round(this.delay / 10));
      out.push(0, 0);
      out.push(0x2c, 0, 0, 0, 0);
      word(this.w);
      word(this.h);
      out.push(0, bits);
      const data = squeeze(f.pixels, bits);
      for (let i = 0; i < data.length; i += 255) {
        const part = data.slice(i, i + 255);
        out.push(part.length, ...part);
      }
      out.push(0);
    }
    out.push(0x3b);
    fs.writeFileSync(path, Buffer.from(out));
    console.log(path.split(/[\\/]/).pop().padEnd(22), `${this.w}x${this.h}`, `${this.frames.length} frames`, `${out.length} bytes`);
  }
}

/** GIF's own way of making files smaller ("LZW"): repeated patterns get a short code. */
function squeeze(pixels, bits) {
  const CLEAR = 1 << bits;
  const END = CLEAR + 1;
  const out = [];
  let buffer = 0;
  let filled = 0;
  let size = bits + 1;
  let next = END + 1;
  let table = new Map();
  const write = (code) => {
    buffer |= code << filled;
    filled += size;
    while (filled >= 8) {
      out.push(buffer & 255);
      buffer >>>= 8;
      filled -= 8;
    }
  };
  write(CLEAR);
  let current = pixels[0];
  for (let i = 1; i < pixels.length; i++) {
    const key = current * 4096 + pixels[i];
    if (table.has(key)) {
      current = table.get(key);
      continue;
    }
    write(current);
    if (next === 4096) {
      write(CLEAR);
      table = new Map();
      size = bits + 1;
      next = END + 1;
    } else {
      if (next === 1 << size) size++;
      table.set(key, next++);
    }
    current = pixels[i];
  }
  write(current);
  write(END);
  if (filled) out.push(buffer & 255);
  return out;
}
