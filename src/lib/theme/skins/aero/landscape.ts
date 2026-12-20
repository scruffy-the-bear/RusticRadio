// =====================================================================
//  landscape.ts — the world outside the window: sky, lake, hills and grass
// =====================================================================
//
// SHADER is a small program that runs on the graphics card, once for every
// pixel (see ../shaderCanvas.ts). It paints the picture from back to front,
// each layer covering part of the one before:
//
//     sky → sun → ribbons of light → clouds → far hills → lake
//         → the big hill with trees and wind turbines → grass up close
//
// Positions: x goes from 0 (left) to `wide` (right), y from 0 (bottom) to 1
// (top). Nearly everything natural here is made of `noise`: smooth random
// bumps. Adding up big, medium and small bumps ("fbm") gives clouds.

import { shaderCanvas } from "../shaderCanvas";

const SHADER = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
out vec4 color;

// ---- random numbers & noise ----
float hash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
float hash2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash2(i), hash2(i + vec2(1, 0)), f.x), mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
  float sum = 0.0, size = 0.5;
  for (int i = 0; i < 5; i++) { sum += noise(p) * size; p = mat2(1.6, 1.2, -1.2, 1.6) * p; size *= 0.5; }
  return sum;
}

// ---- sky ----
vec3 skyColor(float y) {
  vec3 c = mix(vec3(0.80, 0.96, 1.00), vec3(0.28, 0.74, 0.97), smoothstep(0.29, 0.58, y));
  return mix(c, vec3(0.02, 0.36, 0.80), smoothstep(0.52, 1.05, y));
}

// How thick the clouds are at point p. Each cloud is a wide, flat-bottomed
// lump with noise added on, so its outline turns puffy like a cauliflower.
float clouds(vec2 p, float wide) {
  float most = -1.0;
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float s = 0.085 + 0.085 * hash(f + 2.0);                      // size
    float path = wide + 0.9;                                       // drift off one side, come back on the other
    float x = mod(hash(f * 3.1 + 1.0) * path + f * 0.37 + time * (0.0035 + 0.02 * s), path) - 0.45;
    vec2 q = (p - vec2(x, 0.46 + 0.47 * fract(f * 0.618 + 0.12))) / s;
    if (abs(q.x) > 3.2 || q.y < -1.2 || q.y > 2.2) continue;       // too far away to matter
    float d = 1.0 - length(vec2(q.x * 0.42, q.y * (q.y < 0.0 ? 1.9 : 0.80)));
    d += (fbm(q * 1.35 + f * 7.0) - 0.48) * 1.25 + (noise(q * 5.5 + f * 3.0) - 0.5) * 0.16;
    most = max(most, d);
  }
  return most;
}

// Silky ribbons of light across the sky, like the wallpapers of the time.
vec3 ribbons(vec2 p) {
  vec3 light = vec3(0.0);
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    float curve = 0.60 + f * 0.045 + 0.13 * sin(p.x * (1.5 + f * 0.16) + f * 0.55 + time * 0.05) - 0.05 * p.x;
    float d = p.y - curve;
    float silk = smoothstep(0.0, 0.004, d) * exp(-d * (16.0 - f * 1.5)) + 0.6 * exp(-abs(d) * 420.0);
    light += mix(vec3(0.75, 1.0, 1.0), vec3(0.65, 1.0, 0.55), f / 4.0) * silk * 0.11;
  }
  return light;
}

// ---- land ----
float farHills(float x) { return 0.325 + 0.030 * sin(x * 3.1 + 0.6) + 0.020 * sin(x * 6.3 + 2.0) + 0.010 * noise(vec2(x * 9.0, 1.0)); }
float bigHill(float x) { return 0.228 + 0.085 * sin(x * 1.75 + 0.95) + 0.022 * sin(x * 4.3 + 0.4) + 0.004 * noise(vec2(x * 30.0, 4.0)); }

vec3 lawn(vec2 p, float top, vec3 dark, vec3 bright) {
  float depth = (top - p.y) / max(top, 0.01);                   // 0 at the crest, 1 at the bottom
  float stretch = 1.0 / (0.10 + depth);                          // squash the pattern near the crest = perspective
  vec2 q = vec2(p.x * 5.0 * sqrt(stretch), depth * 11.0);
  float patches = fbm(q * 0.55);                                 // sun and cloud shadows passing over
  float blades = noise(vec2(p.x * 260.0, p.y * 90.0)) * 0.6 + noise(vec2(p.x * 520.0, p.y * 160.0)) * 0.4;
  vec3 c = mix(dark, bright, clamp(patches * 1.5 - 0.22, 0.0, 1.0));
  c *= 0.86 + 0.28 * blades;
  c += vec3(0.24, 0.26, 0.03) * exp(-depth * 11.0);              // sunlit edge along the top
  return c;
}

// A round, storybook tree. Returns how much it covers (a) and its color.
vec4 tree(vec2 p, vec2 foot, float s) {
  vec2 q = (p - foot) / s;
  if (abs(q.x) > 1.3 || q.y < -0.1 || q.y > 2.6) return vec4(0.0);
  float trunk = smoothstep(0.09, 0.05, abs(q.x)) * step(q.y, 0.9);
  float lumps = (noise(q * 4.5 + foot * 70.0) - 0.5) * 0.32 + (noise(q * 11.0 + foot * 90.0) - 0.5) * 0.14;
  float crown = length((q - vec2(0.0, 1.45)) / vec2(0.92, 0.98)) + lumps;
  float a = smoothstep(1.02, 0.94, crown);
  float lit = clamp(0.48 + 0.38 * (q.y - 1.45) + 0.34 * q.x - lumps * 1.6, 0.0, 1.0);
  vec3 leaves = mix(vec3(0.03, 0.24, 0.04), vec3(0.50, 0.82, 0.12), lit);
  return mix(vec4(vec3(0.30, 0.20, 0.12), trunk), vec4(leaves, 1.0), a);
}

float stroke(vec2 p, vec2 a, vec2 b, float w1, float w2) {       // a line that gets thinner from a to b
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0);
  return length(p - a - ab * t) - mix(w1, w2, t);
}

float turbine(vec2 p, vec2 foot, float tall, float speed, float px) {
  vec2 hub = foot + vec2(0.0, tall);
  if (length(p - hub) > tall * 1.1) return 0.0;
  float d = stroke(p, foot, hub, tall * 0.022, tall * 0.012);
  d = min(d, length(p - hub) - tall * 0.026);
  for (int i = 0; i < 3; i++) {
    float a = time * speed + float(i) * 2.0944 + foot.x * 7.0;
    d = min(d, stroke(p, hub, hub + vec2(cos(a), sin(a)) * tall * 0.60, tall * 0.021, tall * 0.004));
  }
  return smoothstep(px, -px * 0.3, d);
}

// Long blades of grass right in front of you, swaying in the wind.
vec4 grass(vec2 p) {
  vec4 result = vec4(0.0);
  for (int layer = 0; layer < 9; layer++) {
    float l = float(layer);
    float w = mix(0.0075, 0.017, l / 8.0);                       // closer = bigger
    float reach = mix(0.172, 0.105, l / 8.0);
    float cell = floor(p.x / w);
    for (float k = -3.0; k <= 3.0; k++) {
      float id = cell + k;
      float r = hash(id + l * 57.0), r2 = hash(id * 1.7 + l * 91.0);
      float h = reach * (0.45 + 0.75 * r);
      float t = p.y / h;
      if (t > 1.0) continue;
      float wind = sin(time * 1.1 + id * w * 5.0 + r * 1.5) * 0.010 + 0.006;
      float middle = (id + r2) * w + ((r2 - 0.5) * 0.055 + wind) * t * t;
      float halfWidth = w * 0.34 * pow(1.0 - t, 0.65);
      float d = abs(p.x - middle);
      float a = smoothstep(halfWidth + 0.0007, halfWidth - 0.0004, d);
      if (a <= 0.0) continue;
      vec3 c = mix(vec3(0.015, 0.20, 0.015), mix(vec3(0.28, 0.66, 0.04), vec3(0.62, 0.90, 0.16), r), t * 0.85 + 0.1 * l / 8.0);
      c += vec3(0.22, 0.24, 0.10) * smoothstep(0.0, halfWidth, p.x - middle) * t;   // light on the right side
      result = mix(result, vec4(c, 1.0), a);
    }
  }
  return result;
}

void main() {
  vec2 p = gl_FragCoord.xy / size.y;
  float wide = size.x / size.y, px = 1.2 / size.y;
  vec2 sun = vec2(wide * 0.83, 0.94);
  float toSun = length(p - sun);

  // ---- sky, sun and light ----
  vec3 c = skyColor(p.y);
  float angle = atan(p.y - sun.y, p.x - sun.x);
  float rays = noise(vec2(angle * 9.0, time * 0.04)) * noise(vec2(angle * 21.0 + 4.0, time * 0.03 + 7.0));
  vec3 glow = vec3(1.0, 0.97, 0.86) * (0.95 * exp(-toSun * 9.0) + 0.22 * exp(-toSun * 2.4) + rays * 0.50 * exp(-toSun * 1.7));
  c += ribbons(p);

  // ---- clouds ----
  if (p.y > 0.31) {
    // thin, high-up wisps first
    float wisps = fbm(vec2(p.x * 1.6 + time * 0.004, p.y * 7.0 + 0.4 * noise(p * 3.0)));
    c = mix(c, vec3(1.0), 0.45 * smoothstep(0.52, 0.80, wisps) * smoothstep(0.55, 0.9, p.y));
    // then the big fluffy ones
    float d = clouds(p, wide);
    if (d > 0.0) {
      float towardSun = clouds(p + normalize(sun - p) * 0.030, wide);
      float lit = clamp(0.62 + (d - towardSun) * 1.5 - d * 0.18, 0.0, 1.0);
      vec3 puff = mix(vec3(0.50, 0.73, 0.92), vec3(1.0), smoothstep(0.15, 0.90, lit));
      c = mix(c, puff, smoothstep(0.0, 0.30, d) * 0.97);
    }
  }
  c += glow;

  // ---- hills in the distance, turning blue like far-away things do ----
  float far = farHills(p.x);
  vec3 farColor = mix(vec3(0.34, 0.68, 0.62), vec3(0.50, 0.80, 0.50), smoothstep(0.27, 0.35, p.y) * 0.6 + 0.4 * noise(p * vec2(14.0, 40.0)));
  c = mix(c, farColor, smoothstep(px, -px, p.y - far));

  // ---- the lake: an upside-down copy of the sky and hills, with ripples ----
  const float SHORE = 0.302;
  if (p.y < SHORE) {
    float near = (SHORE - p.y) / SHORE;
    float ripple = (noise(vec2(p.x * 22.0, p.y * 260.0 - time * 0.5)) - 0.5) * (0.010 + near * 0.09);
    float up = 2.0 * SHORE - p.y + ripple;
    vec3 water = mix(skyColor(0.36 + near * 1.1), vec3(0.02, 0.42, 0.66), 0.35 + near * 0.3);
    water = mix(water, vec3(0.20, 0.55, 0.50), 0.75 * smoothstep(px, -px, up - farHills(p.x + ripple)));
    water += vec3(0.9) * pow(noise(vec2(p.x * 60.0 + time * 0.3, p.y * 420.0 - time * 0.7)), 9.0);  // glitter
    c = water;
  }

  // ---- the big hill, with trees and turbines behind and on it ----
  float top = bigHill(p.x);
  float white = 0.0;
  for (int i = 0; i < 3; i++) {
    vec3 spot = i == 0 ? vec3(0.070, 0.112, 0.85) : i == 1 ? vec3(0.222, 0.088, -1.1) : vec3(wide * 0.56, 0.110, 0.95);
    white = max(white, turbine(p, vec2(spot.x, bigHill(spot.x) - 0.01), spot.y, spot.z, px));
  }
  c = mix(c, mix(vec3(0.82, 0.90, 0.97), vec3(1.0), smoothstep(0.28, 0.45, p.y)), white);
  for (int i = 0; i < 7; i++) {
    float f = float(i);
    float x = i < 3 ? 0.128 + f * 0.034 : wide * (0.42 + hash(f) * 0.52);
    vec4 leaf = tree(p, vec2(x, bigHill(x) - 0.006), 0.017 + 0.011 * hash(f + 5.0));
    c = mix(c, leaf.rgb, leaf.a);
  }
  if (p.y < top + px) {
    vec3 green = lawn(p, top, vec3(0.06, 0.42, 0.03), vec3(0.44, 0.80, 0.07));
    // tiny white and yellow flowers
    vec2 grid = p * vec2(70.0, 120.0);
    vec2 id = floor(grid);
    if (hash2(id) > 0.955) green = mix(green, hash2(id + 3.0) > 0.35 ? vec3(1.0) : vec3(1.0, 0.86, 0.15), smoothstep(0.26, 0.12, length(fract(grid) - 0.5)));
    c = mix(c, green, smoothstep(px, -px, p.y - top));
  }
  c += vec3(1.0, 0.95, 0.75) * 0.10 * exp(-toSun * 1.6);          // sunlight in the air

  // ---- grass right in front ----
  if (p.y < 0.21) {
    vec4 g = grass(p);
    c = mix(c, g.rgb, g.a);
  }
  color = vec4(c, 1.0);
}`;

/** Gets a canvas ready for the landscape. Returns its draw function, or null if this computer can't do it. */
export function landscape(canvas: HTMLCanvasElement): ((seconds: number) => void) | null {
  return shaderCanvas(canvas, SHADER);
}
