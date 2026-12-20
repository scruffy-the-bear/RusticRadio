// =====================================================================
//  make-gifs.mjs — draws every GIF used by the Early Web (90s) theme
// =====================================================================
//
// Run it from the project folder after changing something here:
//
//     node scripts/retro-art/make-gifs.mjs
//
// The pictures are saved in src/lib/theme/skins/geocities/gifs/.
// Frames are slow on purpose (150-500 ms each): that's the 90s charm.
//
// Every moving GIF also gets a frozen copy in gifs/still/, which the theme
// uses when "Moving decorations" is switched off in Settings.

import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { Gif } from "./gif.mjs";

const OUT = fileURLToPath(new URL("../../src/lib/theme/skins/geocities/gifs/", import.meta.url));
const STILL = OUT + "still/";
fs.mkdirSync(STILL, { recursive: true });
const RAINBOW = ["#ff0000", "#ff9900", "#ffff00", "#00cc00", "#00ccff", "#3333ff", "#cc00cc", "#ff66cc"];

/** Random numbers that come out the same every time, so the files don't change for no reason. */
function dice(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

/** Saves a GIF, plus a frozen copy of its first frame if it moves. */
function save(g, name) {
  g.save(OUT + name);
  if (g.frames.length === 1) return;
  g.frames.length = 1;
  g.save(STILL + name);
}

// ------------------------------------------------------------ little signs

// "NEW!" sticker that flips its colors
{
  const g = new Gif(36, 18, 450);
  for (const [back, text, edge] of [["#ff0000", "#ffff00", "#ffffff"], ["#ffff00", "#ff0000", "#ff0000"]])
    g.frame((f) => {
      f.burst(18, 9, 14, 18, 13, edge);
      f.disc(18, 9, 15, back, 7);
      f.text("NEW!", 7, 6, text);
    });
  save(g, "new.gif");
}

// "UNDER CONSTRUCTION" barrier with two blinking lamps
{
  const g = new Gif(132, 34, 400);
  for (const on of [0, 1])
    g.frame((f) => {
      for (const x of [14, 110]) {
        f.rect(x, 10, 5, 24, "#999999");
        f.rect(x + 4, 10, 1, 24, "#555555");
        const lit = (x === 14) === !!on;
        f.disc(x + 2, 5, 5, "#000000");
        f.disc(x + 2, 5, 4, lit ? "#ffcc00" : "#884400");
        if (lit) f.disc(x + 1, 4, 1, "#ffffff");
      }
      f.rect(0, 11, 132, 17, "#000000");
      for (let x = 0; x < 132; x++)
        for (let y = 12; y < 27; y++) {
          const edge = y < 15 || y > 23;
          f.dot(x, y, edge ? ((x + y) % 12 < 6 ? "#000000" : "#ffcc00") : "#ffcc00");
        }
      f.text("UNDER CONSTRUCTION", 13, 16, "#000000");
    });
  save(g, "construction.gif");
}

// The spinning globe. The map is 36 x 18 squares: # = land, . = sea.
{
  const MAP = [
    "....................................",
    "......####..#####......#...#####....",
    "..########..####....#.############..",
    "..#########..##...################..",
    "....#######......#################..",
    ".....#####.......#.###.##########...",
    "......####......####..###########...",
    ".......##.......######.###.####.....",
    "........##......#######.##..###.....",
    "..........###....######......#.#....",
    "..........#####....####.......###...",
    "..........#####....####........##...",
    "...........###.....###.#.....####...",
    "...........###.....##........#####..",
    "...........##.................###.#.",
    "...........#......................#.",
    "....................................",
    "####################################",
  ];
  const g = new Gif(48, 48, 160);
  for (let step = 0; step < 12; step++)
    g.frame((f) => {
      for (let y = -23; y <= 23; y++)
        for (let x = -23; x <= 23; x++) {
          const d = Math.hypot(x, y) / 23;
          if (d > 1) continue;
          const z = Math.sqrt(1 - d * d);
          const lat = Math.asin(y / 23.01);
          const lon = Math.atan2(x / 23, z) - (step / 12) * Math.PI * 2 + Math.PI * 4;
          const land = MAP[Math.min(17, Math.floor((lat / Math.PI + 0.5) * 18))][Math.floor((lon / (Math.PI * 2)) * 36) % 36] === "#";
          const light = (-x * 0.5 - y * 0.6) / 23 + z * 0.75; // the lamp is up and to the left
          const shade = light > 0.75 ? 0 : light > 0.35 ? 1 : light > 0.05 ? 2 : 3;
          f.dot(24 + x, 24 + y, (land ? ["#99ff66", "#33cc33", "#118811", "#064406"] : ["#66ccff", "#0066ff", "#0033aa", "#001155"])[shade]);
        }
      f.disc(15, 13, 2, "#ffffff", 1);
    });
  save(g, "globe.gif");
}

// A wall of fire. Each pixel takes the heat from below it and cools down a bit.
{
  const COLORS = [null, "#330000", "#660000", "#990000", "#cc2200", "#ff3300", "#ff6600", "#ff9900", "#ffcc00", "#ffff33", "#ffffcc"];
  const W = 96;
  const H = 22;
  const random = dice(5);
  let heat = Array.from({ length: H }, (_, y) => new Array(W).fill(y === H - 1 ? 10 : 0));
  const g = new Gif(W, H, 130, { wrap: true });
  for (let t = 0; t < 60; t++) {
    const next = heat.map((row) => [...row]);
    for (let y = 0; y < H - 1; y++)
      for (let x = 0; x < W; x++) {
        const from = heat[y + 1][(x + Math.floor(random() * 3) - 1 + W) % W];
        next[y][x] = Math.max(0, from - (random() < 0.46 ? 1 : 0));
      }
    heat = next;
    if (t >= 36 && t % 3 === 0) g.frame((f) => heat.forEach((row, y) => row.forEach((h, x) => f.dot(x, y, COLORS[h]))));
  }
  save(g, "fire.gif");
}

// Moving rainbow line
{
  const g = new Gif(64, 6, 150, { wrap: true });
  for (let step = 0; step < 8; step++)
    g.frame((f) => {
      for (let x = 0; x < 64; x++) {
        const c = RAINBOW[Math.floor(x / 8 + step) % 8];
        f.rect(x, 1, 1, 4, c);
        f.dot(x, 0, "#ffffff");
        f.dot(x, 5, "#333333");
      }
    });
  save(g, "rainbow.gif");
}

// ------------------------------------------------------------ menu pictures (24 x 24)

// Music: two notes hopping
{
  const g = new Gif(24, 24, 300);
  for (const up of [0, 2])
    g.frame((f) => {
      const draw = (color, dx, dy) => {
        f.rect(8 + dx, 4 + dy - up, 2, 14, color);
        f.rect(19 + dx, 2 + dy + up - 1, 2, 14, color);
        f.poly([[8 + dx, 4 + dy - up], [21 + dx, 1 + dy + up], [21 + dx, 6 + dy + up], [8 + dx, 9 + dy - up]], color);
        f.disc(6 + dx, 18 + dy - up, 3, color, 2);
        f.disc(17 + dx, 16 + dy + up, 3, color, 2);
      };
      draw("#000000", 1, 1);
      draw("#ff00ff", 0, 0);
      f.dot(5, 17 - up, "#ffffff");
      f.dot(16, 15 + up, "#ffffff");
    });
  save(g, "icon-music.gif");
}

// Radio: a tower sending out waves
{
  const g = new Gif(24, 24, 300);
  for (let step = 0; step < 4; step++)
    g.frame((f) => {
      for (const [x1, x2] of [[12, 6], [12, 18]]) f.line(x1, 8, x2, 23, "#cc0000", 2);
      f.line(9, 16, 16, 16, "#ffffff");
      f.line(8, 20, 17, 20, "#ffffff");
      f.line(10, 12, 15, 12, "#ffffff");
      f.disc(12, 7, 2, step % 2 ? "#ffff00" : "#ff0000");
      for (let r = 1; r <= step; r++)
        for (const [from, to] of [[150, 210], [-30, 30]]) f.arc(12, 7, 2 + r * 3, from, to, "#00ffff", 1);
    });
  save(g, "icon-radio.gif");
}

// Equalizer: dancing bars
{
  const g = new Gif(24, 24, 200);
  const heights = [[3, 6, 4, 2], [5, 3, 6, 4], [2, 5, 3, 6], [6, 4, 5, 3]];
  for (const set of heights)
    g.frame((f) => {
      f.rect(0, 0, 24, 24, "#808080");
      f.rect(1, 1, 22, 22, "#000000");
      set.forEach((n, i) => {
        for (let b = 0; b < n; b++) f.rect(3 + i * 5, 19 - b * 3, 4, 2, b > 4 ? "#ff0000" : b > 2 ? "#ffff00" : "#00ff00");
      });
    });
  save(g, "icon-equalizer.gif");
}

// Sound Effects: BOOM
{
  const g = new Gif(24, 24, 300);
  for (const [a, b, c, turn] of [["#ff0000", "#ffcc00", "#ffffff", 0], ["#ff6600", "#ffff00", "#ff0000", 0.28], ["#ffcc00", "#ff0000", "#ffff00", 0]])
    g.frame((f) => {
      f.burst(12, 12, 9, 12, 7, "#000000", turn);
      f.burst(12, 12, 9, 11, 6, a, turn);
      f.burst(12, 12, 9, 7, 4, b, turn);
      f.disc(12, 12, 2, c);
    });
  save(g, "icon-sfx.gif");
}

// SFX Editor: scissors snipping a wave
{
  const g = new Gif(24, 24, 350);
  for (const open of [0, 1])
    g.frame((f) => {
      for (let x = 12; x < 24; x++) f.rect(x, 12 - ((x * 7) % 5), 1, ((x * 7) % 5) * 2 + 1, "#00cc00");
      const gap = open ? 6 : 2;
      f.line(6, 8 - gap / 2, 18, 12 + gap, "#cccccc", 2);
      f.line(6, 16 + gap / 2, 18, 12 - gap, "#eeeeee", 2);
      for (const y of [6 - gap / 2, 18 + gap / 2]) {
        f.disc(4, y, 4, "#0033cc", 3);
        f.disc(4, y, 2, null, 1);
      }
      f.dot(12, 12, "#333333");
    });
  save(g, "icon-sfx-editor.gif");
}

// Settings: a turning cog
{
  const g = new Gif(24, 24, 250);
  for (const turn of [0, 0.13, 0.26])
    g.frame((f) => {
      for (const [r, c, d] of [[12, "#333333", 1], [11, "#c0c0c0", 0]])
        for (let i = 0; i < 8; i++) {
          const a = turn + (i * Math.PI) / 4;
          f.line(12 + d, 12 + d, 12 + Math.cos(a) * (r - 2) + d, 12 + Math.sin(a) * (r - 2) + d, c, 3);
        }
      f.disc(12, 12, 8, "#c0c0c0");
      f.arc(12, 12, 7, 180, 300, "#ffffff");
      f.arc(12, 12, 7, 0, 120, "#666666");
      f.disc(12, 12, 3, "#333333");
      f.disc(12, 12, 2, "#ffff00");
    });
  save(g, "icon-settings.gif");
}

// The mascot: a dancing boombox
{
  const g = new Gif(64, 52, 220);
  const moves = [[0, 0], [-3, 2], [0, 0], [3, 2]];
  moves.forEach(([lean, squash], n) =>
    g.frame((f) => {
      const x = 6 + lean;
      const y = 16 + squash;
      const h = 28 - squash;
      // arms and legs
      f.line(x, y + 14, x - 5, y + (n % 2 ? 4 : 20), "#ffffff", 2);
      f.line(x + 50, y + 14, x + 54, y + (n % 2 ? 20 : 4), "#ffffff", 2);
      f.line(x + 14, y + h, 18 - lean, 50, "#ffffff", 2);
      f.line(x + 36, y + h, 42 - lean, 50, "#ffffff", 2);
      f.rect(14 - lean, 49, 8, 3, "#ff0000");
      f.rect(40 - lean, 49, 8, 3, "#ff0000");
      // handle and body
      f.rect(x + 8, y - 7, 35, 3, "#999999");
      f.rect(x + 8, y - 7, 3, 8, "#999999");
      f.rect(x + 40, y - 7, 3, 8, "#999999");
      f.rect(x - 1, y - 1, 53, h + 2, "#000000");
      f.rect(x, y, 51, h, "#ff00cc");
      f.rect(x, y, 51, 2, "#ff99ee");
      f.rect(x, y + h - 2, 51, 2, "#990077");
      // speakers are the eyes
      const size = n % 2 ? 8 : 7;
      for (const cx of [x + 11, x + 39]) {
        f.disc(cx, y + 13, size, "#000000");
        f.disc(cx, y + 13, size - 2, "#ffffff");
        f.disc(cx + lean / 2, y + 13, 2, "#000000");
      }
      // a smiling tape door
      f.rect(x + 20, y + 16, 11, 8, "#000000");
      f.rect(x + 21, y + 17, 9, 3, "#ffff00");
      f.arc(x + 25, y + 18, 3, 20, 160, "#ff0000");
      RAINBOW.slice(0, 5).forEach((c, i) => f.rect(x + 17 + i * 4, y + 4, 2, 2, RAINBOW[(i + n) % 8]));
      // music notes float off
      const note = (nx, ny, c) => {
        f.rect(nx + 2, ny, 1, 6, c);
        f.rect(nx + 3, ny, 2, 2, c);
        f.disc(nx + 1, ny + 6, 1, c);
      };
      note(2, 6 - n * 2 + 2, "#00ffff");
      note(56, 4 + ((n + 2) % 4) * -1 + 2, "#ffff00");
    }),
  );
  save(g, "boombox.gif");
}

// ------------------------------------------------------------ badges (88 x 31, the classic size)

function badge(name, frames, draw) {
  const g = new Gif(88, 31, 500);
  for (let n = 0; n < frames; n++)
    g.frame((f) => {
      f.fill("#c0c0c0");
      f.rect(0, 0, 88, 1, "#ffffff");
      f.rect(0, 0, 1, 31, "#ffffff");
      f.rect(0, 30, 88, 1, "#404040");
      f.rect(87, 0, 1, 31, "#404040");
      draw(f, n);
    });
  save(g, name);
}

badge("badge-800x600.gif", 2, (f, n) => {
  f.rect(4, 5, 24, 18, "#808080");
  f.rect(6, 7, 20, 14, n ? "#0000ff" : "#008080");
  f.rect(8, 9, 8, 5, "#ffffff");
  f.rect(8, 9, 8, 1, "#000080");
  f.rect(12, 23, 8, 2, "#808080");
  f.rect(8, 25, 16, 2, "#606060");
  f.text("Best in", 34, 6, "#000000");
  f.text("800x600", 34, 17, n ? "#cc0000" : "#000080");
});
badge("badge-notepad.gif", 1, (f) => {
  f.rect(2, 2, 84, 27, "#000080");
  f.rect(6, 5, 17, 21, "#ffffff");
  f.rect(6, 5, 17, 3, "#3399ff");
  for (const y of [11, 14, 17, 20]) f.rect(8, y, 13, 1, "#808080");
  f.line(18, 24, 26, 10, "#ffcc00", 2);
  f.text("Made with", 30, 6, "#ffffff");
  f.text("Notepad", 34, 17, "#ffff00");
});
badge("badge-now.gif", 2, (f, n) => {
  f.rect(2, 2, 84, 27, "#000000");
  for (let i = 0; i < 12; i++) f.dot(5 + ((i * 37) % 78), 4 + ((i * 17) % 22), i % 2 === n ? "#ffffff" : "#666666");
  f.rect(4, 4, 24, 23, "#cc0066");
  f.outlined("R", 13, 12, "#ffff00", "#660033");
  f.text("RUSTIC", 37, 6, "#00ffff");
  f.text("NOW!", 43, 17, n ? "#ffff00" : "#ff0000");
});
badge("badge-ears.gif", 2, (f, n) => {
  f.rect(2, 2, 84, 27, "#006600");
  f.disc(15, 15, 8, "#ffcc99", 10);
  f.disc(16, 15, 5, "#cc8855", 7);
  f.disc(17, 16, 2, "#ffcc99", 4);
  if (n) for (const r of [12, 15]) f.arc(15, 15, r, -35, 35, "#ffff00");
  f.text("Best with", 33, 6, "#ffffff");
  f.text("2 EARS", 39, 17, "#ccff00");
});

// ------------------------------------------------------------ background tiles

// Twinkling stars (behind the menu and the banner)
{
  const g = new Gif(128, 128, 450, { wrap: true });
  const random = dice(11);
  const stars = Array.from({ length: 60 }, () => ({
    x: random() * 128,
    y: random() * 128,
    color: ["#ffffff", "#ffffff", "#99ccff", "#ffff99", "#ff99cc"][Math.floor(random() * 5)],
    beat: Math.floor(random() * 4),
    big: random() < 0.16,
  }));
  for (let n = 0; n < 4; n++)
    g.frame((f) => {
      f.fill("#000022");
      for (const s of stars) {
        const bright = (s.beat + n) % 4;
        if (s.big) {
          const r = [1, 2, 3, 2][bright];
          f.rect(s.x - r, s.y, r * 2 + 1, 1, s.color);
          f.rect(s.x, s.y - r, 1, r * 2 + 1, s.color);
          f.rect(s.x - 1, s.y - 1, 3, 3, s.color);
        } else f.dot(s.x, s.y, bright === 0 ? "#555577" : s.color);
      }
    });
  save(g, "stars.gif");
}

/** One still, repeating picture. */
function tile(name, size, draw) {
  const g = new Gif(size, size, 1000, { wrap: true });
  g.frame(draw);
  save(g, name);
}

// Music: notes on teal
tile("tile-music.gif", 72, (f) => {
  f.fill("#00b3b3");
  for (let y = 0; y < 72; y++) for (let x = 0; x < 72; x++) if ((x + y) % 4 === 0 && x % 2 === 0) f.dot(x, y, "#00a3a3");
  const note = (x, y, c, two) => {
    for (const [d, color] of [[2, "#006666"], [0, c]]) {
      f.rect(x + 4 + d, y + d, 2, 15, color);
      f.disc(x + 2 + d, y + 15 + d, 4, color, 3);
      if (two) {
        f.rect(x + 14 + d, y + d, 2, 15, color);
        f.disc(x + 12 + d, y + 15 + d, 4, color, 3);
        f.rect(x + 4 + d, y + d, 12, 4, color);
      } else f.poly([[x + 6 + d, y + d], [x + 13 + d, y + 6 + d], [x + 11 + d, y + 11 + d], [x + 6 + d, y + 5 + d]], color);
    }
  };
  note(8, 8, "#ffff66", true);
  note(46, 24, "#ff66cc", false);
  note(16, 46, "#ffffff", false);
  note(48, 60, "#99ff33", true);
});

// Radio: lightning on purple
tile("tile-radio.gif", 80, (f) => {
  f.fill("#6633cc");
  for (const [cx, cy] of [[20, 20], [60, 60]]) for (const r of [8, 13, 18]) f.arc(cx, cy, r, 0, 360, "#7f4de6", 2);
  const bolt = (x, y, c) => {
    const shape = (d) => [[10, 0], [2, 13], [8, 13], [3, 26], [18, 9], [11, 9], [17, 0]].map(([px, py]) => [x + px + d, y + py + d]);
    f.poly(shape(2), "#331a66");
    f.poly(shape(0), c);
  };
  bolt(50, 8, "#ffff00");
  bolt(10, 48, "#00ffcc");
});

// Equalizer: shapes and squiggles on hot pink
tile("tile-equalizer.gif", 88, (f) => {
  f.fill("#ff66b3");
  for (let x = 0; x < 26; x++) f.rect(6 + x, 14 + Math.round(Math.sin(x / 2.4) * 4), 2, 3, "#ffff00");
  for (let x = 0; x < 26; x++) f.rect(52 + x, 68 + Math.round(Math.sin(x / 2.4) * 4), 2, 3, "#33ffff");
  f.poly([[58, 8], [78, 14], [62, 28]], "#6600cc");
  f.poly([[12, 50], [30, 56], [16, 70]], "#00cc66");
  f.disc(44, 42, 7, "#ffffff");
  f.disc(44, 42, 4, "#ff66b3");
  for (const [x, y] of [[36, 12], [70, 44], [38, 74], [8, 34], [82, 82]]) f.rect(x, y, 4, 4, "#330066");
});

// Sound Effects: cartoon bursts on orange
tile("tile-sfx.gif", 96, (f) => {
  f.fill("#ff9900");
  for (let y = 0; y < 96; y += 8) for (let x = (y / 8) % 2 ? 4 : 0; x < 96; x += 8) f.disc(x, y, 1, "#ffb340");
  const pow = (x, y, word, a, b) => {
    f.burst(x + 2, y + 2, 11, 22, 14, "#663300");
    f.burst(x, y, 11, 22, 14, a);
    f.outlined(word, x - word.length * 3 + 1, y - 3, b, "#000000");
  };
  pow(26, 26, "POW", "#ffff33", "#ff0000");
  pow(72, 72, "ZAP", "#66ffff", "#ffffff");
});

// SFX Editor: green graph paper with a sound wave
tile("tile-sfx-editor.gif", 64, (f) => {
  f.fill("#003300");
  for (let i = 0; i < 64; i += 16) {
    f.rect(i, 0, 1, 64, "#006600");
    f.rect(0, i, 64, 1, "#006600");
  }
  for (let x = 0; x < 64; x++) {
    const y = 32 + Math.sin((x / 64) * Math.PI * 4) * 13;
    f.rect(x, y, 1, 3, "#33ff33");
  }
});

// Settings: fluffy clouds
tile("tile-settings.gif", 128, (f) => {
  f.fill("#6699ff");
  const random = dice(4);
  for (const [cx, cy, size] of [[34, 30, 1], [96, 66, 1.2], [26, 102, 0.8], [104, 8, 0.6]])
    for (const [color, dy] of [["#99bbff", 5], ["#ccddff", 2], ["#ffffff", -1]])
      for (let i = 0; i < 9; i++) f.disc(cx + (random() - 0.5) * 34 * size, cy + dy + (random() - 0.5) * 9 * size, (5 + random() * 5) * size, color, (4 + random() * 3) * size);
});
