// =====================================================================
//  make-fonts.mjs — builds the two fonts used by the Y2K theme
// =====================================================================
//
// Run it from the project folder after changing a letter:
//
//     node scripts/retro-art/make-fonts.mjs
//
// It writes two files into src/lib/theme/skins/y2k/fonts/:
//
//   RusticFuture.ttf   wide, square-ish "welcome to the future" capitals.
//                      Every letter is a few thick lines, listed in LETTERS.
//   RusticPixel.ttf    the tiny 5x7 letters from pixelFont.mjs, like the
//                      ones in Flash movies and on LCD screens.
//
// We made them ourselves, so there's nothing to download and no font license
// to worry about.

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { PIXEL_FONT } from "./pixelFont.mjs";

const OUT = fileURLToPath(new URL("../../src/lib/theme/skins/y2k/fonts/", import.meta.url));

// ------------------------------------------------------------ RusticFuture's letters
//
// Letters are 720 units tall. We list the MIDDLE of each thick line.
// L/R = left/right, B/T = bottom/top, M = middle, C = center.
// A third number in a point rounds that corner; bigger = rounder.

const THICK = 118;
const L = 60, R = 620, C = 340, B = 60, T = 660, M = 360;
const Q = 175; // the usual corner roundness
const LOOP = "loop"; // put first in a line to join its end back to its start

// letter: [width, line, line, ...]
const LETTERS = {
  A: [680, [[L, 0], [L, T, Q], [R, T, Q], [R, 0]], [[L, 290], [R, 290]]],
  B: [680, [[L, M], [590, M, 130], [590, T, 150], [L, T], [L, B], [R, B, Q], [R, M, 140], [520, M]]],
  C: [660, [[640, T], [L, T, Q], [L, B, Q], [640, B]]],
  D: [680, [LOOP, [L, B], [L, T], [R, T, Q + 50], [R, B, Q + 50]]],
  E: [630, [[610, T], [L, T, Q], [L, B, Q], [610, B]], [[L, M], [560, M]]],
  F: [610, [[600, T], [L, T, Q], [L, 0]], [[L, 340], [540, 340]]],
  G: [680, [[640, T], [L, T, Q], [L, B, Q], [R, B, 90], [R, 340], [360, 340]]],
  H: [680, [[L, 0], [L, 720]], [[R, 0], [R, 720]], [[L, M], [R, M]]],
  I: [120, [[L, 0], [L, 720]]],
  J: [640, [[580, 720], [580, B, Q], [L, B, Q], [L, 230]]],
  K: [660, [[L, 0], [L, 720]], [[L, M], [300, M], [600, 720]], [[300, M], [610, 0]]],
  L: [600, [[L, 720], [L, B, Q], [590, B]]],
  M: [880, [[L, 0], [L, T, Q], [820, T, Q], [820, 0]], [[440, T], [440, 0]]],
  N: [680, [[L, 0], [L, T, Q], [R, T, Q], [R, 0]]],
  O: [680, [LOOP, [L, B, Q], [L, T, Q], [R, T, Q], [R, B, Q]]],
  P: [660, [[L, 0], [L, T], [600, T, Q], [600, 260, Q], [L, 260]]],
  Q: [680, [LOOP, [L, B, Q], [L, T, Q], [R, T, Q], [R, B, Q]], [[400, 230], [660, -40]]],
  R: [680, [[L, 0], [L, T], [R, T, Q], [R, 290, Q], [L, 290]], [[390, 290], [610, 0]]],
  S: [670, [[630, T], [L, T, 150], [L, M, 150], [610, M, 150], [610, B, 150], [40, B]]],
  T: [640, [[0, T], [640, T]], [[320, T], [320, 0]]],
  U: [680, [[L, 720], [L, B, Q], [R, B, Q], [R, 720]]],
  V: [700, [[45, 720], [350, 50], [655, 720]]],
  W: [880, [[L, 720], [L, B, Q], [820, B, Q], [820, 720]], [[440, 720], [440, B]]],
  X: [680, [[40, 0], [640, 720]], [[40, 720], [640, 0]]],
  Y: [680, [[L, 720], [L, 330, Q], [R, 330, Q], [R, 720]], [[C, 330], [C, 0]]],
  Z: [660, [[30, T], [560, T], [100, B], [640, B]]],
  0: [680, [LOOP, [L, B, Q], [L, T, Q], [R, T, Q], [R, B, Q]], [[C, 290], [C, 430]]],
  1: [330, [[30, T], [240, T], [240, 0]]],
  2: [670, [[50, T], [610, T, 150], [610, M, 150], [L, M, 150], [L, B], [640, B]]],
  3: [660, [[40, T], [600, T, 150], [600, B, 150], [40, B]], [[150, M], [600, M]]],
  4: [680, [[L, 720], [L, 260], [670, 260]], [[510, 720], [510, 0]]],
  5: [670, [[620, T], [L, T], [L, 400], [610, 400, 150], [610, B, 150], [40, B]]],
  6: [670, [[600, T], [L, T, Q], [L, B, Q], [610, B, 150], [610, 380, 150], [L, 380]]],
  7: [630, [[20, T], [570, T, 90], [250, 0]]],
  8: [680, [LOOP, [L, B, Q], [L, T, Q], [R, T, Q], [R, B, Q]], [[L, M], [R, M]]],
  9: [670, [[70, B], [610, B, Q], [610, T, Q], [L, T, 150], [L, 340, 150], [610, 340]]],
  ".": [130, [[65, 0], [65, 118]]],
  ",": [130, [[65, 118], [40, -90]]],
  ":": [130, [[65, 130], [65, 248]], [[65, 450], [65, 568]]],
  "-": [380, [[20, 340], [360, 340]]],
  "–": [560, [[20, 340], [540, 340]]],
  "+": [520, [[20, 340], [500, 340]], [[260, 100], [260, 580]]],
  "=": [520, [[20, 230], [500, 230]], [[20, 450], [500, 450]]],
  "/": [430, [[20, -40], [410, 760]]],
  "!": [130, [[65, 0], [65, 118]], [[65, 230], [65, 720]]],
  "?": [600, [[40, T], [540, T, 150], [540, M, 120], [290, M, 60], [290, 220]], [[290, 0], [290, 118]]],
  "(": [290, [[270, 740], [80, 740, 140], [80, -20, 140], [270, -20]]],
  ")": [290, [[20, 740], [210, 740, 140], [210, -20, 140], [20, -20]]],
  "&": [720, [[700, 0], [130, 560, 60], [200, T, 90], [430, T, 90], [430, 480, 90], [L, 320, 120], [L, B, 150], [600, B, 150], [600, 330]]],
  "'": [130, [[65, 500], [65, 720]]],
  "’": [130, [[65, 500], [65, 720]]],
  '"': [300, [[65, 500], [65, 720]], [[235, 500], [235, 720]]],
  "“": [300, [[65, 500], [65, 720]], [[235, 500], [235, 720]]],
  "”": [300, [[65, 500], [65, 720]], [[235, 500], [235, 720]]],
  "%": [760, [LOOP, [50, 440, 60], [50, 670, 60], [270, 670, 60], [270, 440, 60]], [LOOP, [490, 50, 60], [490, 280, 60], [710, 280, 60], [710, 50, 60]], [[130, -20], [630, 740]]],
  "…": [560, [[65, 0], [65, 118]], [[280, 0], [280, 118]], [[495, 0], [495, 118]]],
  "·": [130, [[65, 290], [65, 408]]],
};

// ------------------------------------------------------------ lines → outlines

/** Replaces rounded corners by lots of short straight bits. */
function smooth(points, loop) {
  const out = [];
  points.forEach((p, i) => {
    const before = points[i - 1] ?? (loop ? points.at(-1) : null);
    const after = points[i + 1] ?? (loop ? points[0] : null);
    if (!p[2] || !before || !after) return out.push([p[0], p[1]]);
    const toward = (q) => {
      const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const r = Math.min(p[2], d * (q[2] ? 0.5 : 1));
      return [p[0] + ((q[0] - p[0]) / d) * r, p[1] + ((q[1] - p[1]) / d) * r];
    };
    const a = toward(before);
    const b = toward(after);
    for (let k = 0; k <= 7; k++) {
      // A bulging curve from a to b: the squarish corner that makes it look "Y2K".
      const t = k / 7;
      const bend = 0.78;
      const c1 = [a[0] + (p[0] - a[0]) * bend, a[1] + (p[1] - a[1]) * bend];
      const c2 = [b[0] + (p[0] - b[0]) * bend, b[1] + (p[1] - b[1]) * bend];
      const u = 1 - t;
      out.push([0, 1].map((n) => u ** 3 * a[n] + 3 * u * u * t * c1[n] + 3 * u * t * t * c2[n] + t ** 3 * b[n]));
    }
  });
  return out;
}

/** The edge of a thick line, `side` units to its left (or right, if negative). */
function edge(points, loop, side) {
  const n = points.length;
  return points.map((p, i) => {
    const a = points[i - 1] ?? (loop ? points[n - 1] : null);
    const b = points[i + 1] ?? (loop ? points[0] : null);
    const normal = (q, r) => {
      const d = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
      return [-(r[1] - q[1]) / d, (r[0] - q[0]) / d];
    };
    if (!a || !b) {
      const [nx, ny] = a ? normal(a, p) : normal(p, b);
      return [p[0] + nx * side, p[1] + ny * side];
    }
    const n1 = normal(a, p);
    const n2 = normal(p, b);
    const mx = n1[0] + n2[0];
    const my = n1[1] + n2[1];
    const stretch = Math.min(2 / Math.max(0.05, mx * mx + my * my), 1.7); // how far a sharp corner sticks out
    return [p[0] + mx * side * stretch, p[1] + my * side * stretch];
  });
}

/** Fonts want outer edges clockwise and holes the other way round. */
function turned(shape, clockwise) {
  let area = 0;
  shape.forEach(([x, y], i) => {
    const [x2, y2] = shape[(i + 1) % shape.length];
    area += x * y2 - x2 * y;
  });
  return area < 0 === clockwise ? shape : [...shape].reverse();
}

function strokeToShapes(line) {
  const loop = line[0] === LOOP;
  const points = smooth(loop ? line.slice(1) : line, loop);
  const one = edge(points, loop, THICK / 2);
  const two = edge(points, loop, -THICK / 2);
  if (!loop) return [turned([...one, ...two.reverse()], true)];
  const size = (s) => Math.max(...s.map((p) => p[0])) - Math.min(...s.map((p) => p[0]));
  const [outer, inner] = size(one) > size(two) ? [one, two] : [two, one];
  return [turned(outer, true), turned(inner, false)];
}

// ------------------------------------------------------------ writing a .ttf file
//
// A font file is a set of "tables": glyf = the shapes, cmap = which shape
// belongs to which letter, hmtx = how wide each one is, and so on.

const u16 = (n) => [(n >> 8) & 255, n & 255];
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

/** glyphs = [{ codes: [65, 97], width, shapes: [[[x, y], ...], ...] }] (the first one is the "missing letter" box) */
function writeFont(file, family, { unitsPerEm, ascent, descent }, glyphs) {
  const glyf = [];
  const loca = [];
  const metrics = [];
  let maxPoints = 0;
  let maxShapes = 0;
  const all = { x1: 0, y1: 0, x2: 0, y2: 0 };
  for (const g of glyphs) {
    loca.push(glyf.length / 2);
    const shapes = g.shapes.map((s) => s.map(([x, y]) => [Math.round(x), Math.round(y)]).filter((p, i, list) => i === 0 || p[0] !== list[i - 1][0] || p[1] !== list[i - 1][1]));
    const points = shapes.flat();
    const left = points.length ? Math.min(...points.map((p) => p[0])) : 0;
    metrics.push([Math.round(g.width), left]);
    if (!points.length) continue;
    const box = { x1: left, y1: Math.min(...points.map((p) => p[1])), x2: Math.max(...points.map((p) => p[0])), y2: Math.max(...points.map((p) => p[1])) };
    all.x1 = Math.min(all.x1, box.x1);
    all.y1 = Math.min(all.y1, box.y1);
    all.x2 = Math.max(all.x2, box.x2);
    all.y2 = Math.max(all.y2, box.y2);
    maxPoints = Math.max(maxPoints, points.length);
    maxShapes = Math.max(maxShapes, shapes.length);
    const bytes = [...u16(shapes.length), ...u16(box.x1), ...u16(box.y1), ...u16(box.x2), ...u16(box.y2)];
    let end = -1;
    for (const s of shapes) bytes.push(...u16((end += s.length)));
    bytes.push(0, 0);
    points.forEach((_, i) => bytes.push(i === 0 ? 0x41 : 0x01)); // 0x40 = "shapes may overlap"
    for (const axis of [0, 1]) {
      let last = 0;
      for (const p of points) {
        bytes.push(...u16(p[axis] - last));
        last = p[axis];
      }
    }
    if (bytes.length % 2) bytes.push(0);
    glyf.push(...bytes);
  }
  loca.push(glyf.length / 2);

  const map = glyphs.flatMap((g, i) => g.codes.map((code) => [code, i])).sort((a, b) => a[0] - b[0]);
  const segments = [...map.map(([code, i]) => [code, (i - code) & 0xffff]), [0xffff, 1]];
  const search = 2 ** Math.floor(Math.log2(segments.length)) * 2;
  const sub = [
    ...u16(segments.length * 2), ...u16(search), ...u16(Math.log2(search / 2)), ...u16(segments.length * 2 - search),
    ...segments.flatMap((s) => u16(s[0])), 0, 0,
    ...segments.flatMap((s) => u16(s[0])),
    ...segments.flatMap((s) => u16(s[1])),
    ...segments.flatMap(() => [0, 0]),
  ];
  const cmap = [...u16(0), ...u16(1), ...u16(3), ...u16(1), ...u32(12), ...u16(4), ...u16(sub.length + 6), ...u16(0), ...sub];

  const names = [[1, family], [2, "Regular"], [3, family + " 1.0"], [4, family], [5, "Version 1.0"], [6, family.replaceAll(" ", "")]];
  const text = [];
  const records = names.flatMap(([id, value]) => {
    const bytes = [...value].flatMap((c) => u16(c.charCodeAt(0)));
    const record = [...u16(3), ...u16(1), ...u16(0x409), ...u16(id), ...u16(bytes.length), ...u16(text.length)];
    text.push(...bytes);
    return record;
  });
  const widest = Math.max(...metrics.map((m) => m[0]));
  const average = Math.round(metrics.reduce((sum, m) => sum + m[0], 0) / metrics.length);
  const tables = {
    "OS/2": [
      ...u16(4), ...u16(average), ...u16(400), ...u16(5), ...u16(0), ...[650, 600, 0, 75, 650, 600, 0, 350, 50, 300].flatMap(u16), ...u16(0),
      ...new Array(10).fill(0), ...u32(1), ...u32(0), ...u32(0), ...u32(0), ...Buffer.from("RRAD"), ...u16(0x40),
      ...u16(map[0][0]), ...u16(Math.min(0xffff, map.at(-1)[0])), ...u16(ascent), ...u16(-descent), ...u16(0), ...u16(ascent), ...u16(descent),
      ...u32(1), ...u32(0), ...u16(500), ...u16(700), ...u16(0), ...u16(32), ...u16(1),
    ],
    cmap,
    glyf,
    head: [
      ...u32(0x10000), ...u32(0x10000), ...u32(0), ...u32(0x5f0f3cf5), ...u16(0x0b), ...u16(unitsPerEm), ...new Array(16).fill(0),
      ...u16(all.x1), ...u16(all.y1), ...u16(all.x2), ...u16(all.y2), ...u16(0), ...u16(8), ...u16(2), ...u16(0), ...u16(0),
    ],
    hhea: [...u32(0x10000), ...u16(ascent), ...u16(-descent), ...u16(0), ...u16(widest), ...u16(all.x1), ...u16(0), ...u16(all.x2), ...u16(1), ...new Array(14).fill(0), ...u16(metrics.length)],
    hmtx: metrics.flatMap((m) => [...u16(m[0]), ...u16(m[1])]),
    loca: loca.flatMap(u16),
    maxp: [...u32(0x10000), ...u16(glyphs.length), ...u16(maxPoints), ...u16(maxShapes), ...u16(0), ...u16(0), ...u16(1), ...new Array(16).fill(0)],
    name: [...u16(0), ...u16(names.length), ...u16(6 + records.length), ...records, ...text],
    post: [...u32(0x30000), ...new Array(28).fill(0)],
  };
  if (glyf.length / 2 > 0xffff) throw new Error("Font too big");

  const checksum = (bytes) => {
    let sum = 0;
    for (let i = 0; i < bytes.length; i += 4) sum = (sum + (((bytes[i] ?? 0) << 24) | ((bytes[i + 1] ?? 0) << 16) | ((bytes[i + 2] ?? 0) << 8) | (bytes[i + 3] ?? 0))) >>> 0;
    return sum;
  };
  const tags = Object.keys(tables);
  const power = 2 ** Math.floor(Math.log2(tags.length)) * 16;
  const header = [...u32(0x10000), ...u16(tags.length), ...u16(power), ...u16(Math.log2(power / 16)), ...u16(tags.length * 16 - power)];
  const body = [];
  let headAt = 0;
  for (const tag of tags) {
    const at = 12 + tags.length * 16 + body.length;
    if (tag === "head") headAt = at;
    header.push(...Buffer.from(tag), ...u32(checksum(tables[tag])), ...u32(at), ...u32(tables[tag].length));
    for (const b of tables[tag]) body.push(b); // (one at a time: "...spread" can't handle this many)
    while (body.length % 4) body.push(0);
  }
  const data = Buffer.from([...header, ...body]);
  data.writeUInt32BE((0xb1b0afba - checksum(data)) >>> 0, headAt + 8);
  fs.writeFileSync(OUT + file, data);
  console.log(file, `${glyphs.length} letters`, `${data.length} bytes`);
}

// ------------------------------------------------------------ go!

const GAP = 80; // space between letters
const future = [
  { codes: [], width: 600, shapes: [] },
  { codes: [32, 160], width: 380, shapes: [] },
  ...Object.entries(LETTERS).map(([letter, [width, ...lines]]) => ({
    // Small letters look the same as capitals.
    codes: [...new Set([letter.charCodeAt(0), letter.toLowerCase().charCodeAt(0)])],
    width: width + GAP,
    shapes: lines.flatMap(strokeToShapes).map((s) => s.map(([x, y]) => [x + GAP / 2, y])),
  })),
];
writeFont("RusticFuture.ttf", "Rustic Future", { unitsPerEm: 1000, ascent: 900, descent: 250 }, future);

const PX = 100; // one pixel
const pixel = [
  { codes: [], width: 6 * PX, shapes: [] },
  ...Object.entries(PIXEL_FONT).map(([letter, columns]) => {
    const shapes = [];
    columns.forEach((bits, x) => {
      // Each unbroken run of pixels in a column becomes one rectangle.
      for (let row = 0; row < 8; row++) {
        if (!(bits & (1 << row))) continue;
        const start = row;
        while (row < 7 && bits & (1 << (row + 1))) row++;
        const top = (7 - start) * PX;
        const bottom = (7 - row - 1) * PX;
        shapes.push([[x * PX, bottom], [x * PX, top], [(x + 1) * PX, top], [(x + 1) * PX, bottom]]);
      }
    });
    return { codes: letter === " " ? [32, 160] : [letter.charCodeAt(0)], width: 6 * PX, shapes };
  }),
];
writeFont("RusticPixel.ttf", "Rustic Pixel", { unitsPerEm: 800, ascent: 700, descent: 200 }, pixel);
