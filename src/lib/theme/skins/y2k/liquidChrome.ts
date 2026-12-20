// =====================================================================
//  liquidChrome.ts — blobs of melted metal, drawn by the graphics card
// =====================================================================
//
// The text in SHADER below is a small program that runs on the graphics card,
// once for every pixel (see ../shaderCanvas.ts). It works out each color like this:
//   1. Shoot an imaginary ray from the pixel into the scene.
//   2. Walk along it until it bumps into a blob ("ray marching"). `shape()`
//      says how far away the nearest blob is, so we know how big a step is safe.
//   3. Chrome has no color of its own: it mirrors the room. So we bounce the
//      ray off the surface and look up what it hits in `room()`, which has the
//      classic chrome look: bright sky, a hard dark horizon, then the floor.

import { shaderCanvas } from "../shaderCanvas";

const SHADER = `#version 300 es
precision highp float;
uniform vec2 size;
uniform float time;
out vec4 color;

// Melts two shapes together instead of letting them just touch.
float melt(float a, float b, float k) {
  float h = max(k - abs(a - b), 0.0) / k;
  return min(a, b) - h * h * k * 0.25;
}

// Distance from point p to the nearest bit of metal.
float shape(vec3 p) {
  float d = length(p) - 0.62;
  for (int i = 0; i < 5; i++) {
    float f = float(i);
    vec3 c = vec3(sin(time * 0.7 + f * 2.1) * 0.86, cos(time * 0.55 + f * 1.7) * 0.5, sin(time * 0.4 + f * 1.3) * 0.5);
    d = melt(d, length(p - c) - 0.24 - 0.05 * sin(f * 3.0), 0.55);
  }
  return d;
}

vec3 room(vec3 r) {
  float y = r.y + 0.06 * sin(r.x * 5.0 + time * 0.4);
  vec3 sky = mix(vec3(0.62, 0.80, 0.94), vec3(0.04, 0.16, 0.34), smoothstep(0.05, 0.75, y));
  sky = mix(sky, vec3(1.0), smoothstep(0.78, 0.93, y));            // a bright lamp above
  vec3 ground = mix(vec3(0.015, 0.03, 0.06), vec3(0.50, 0.62, 0.72), smoothstep(0.0, -0.8, y));
  vec3 c = mix(ground, sky, smoothstep(-0.015, 0.02, y));
  c += vec3(0.55, 1.0, 0.1) * smoothstep(0.72, 1.0, r.x) * 0.55;     // neon green light from the right
  c += vec3(0.0, 0.65, 1.0) * smoothstep(0.65, 1.0, -r.x) * 0.60;    // cyan from the left
  return c;
}

void main() {
  vec2 uv = (gl_FragCoord.xy * 2.0 - size) / min(size.x, size.y);
  vec3 eye = vec3(uv * 1.25, 3.0), ray = vec3(0.0, 0.0, -1.0);
  float travelled = 0.0, nearest = 1.0;
  for (int i = 0; i < 56; i++) {
    float d = shape(eye + ray * travelled);
    nearest = min(nearest, d);
    if (d < 0.002 || travelled > 5.0) break;
    travelled += d * 0.9;
  }
  float edge = 1.0 - smoothstep(0.0, 0.012, nearest);               // soft outline
  if (edge <= 0.0) { color = vec4(0.0); return; }
  vec3 p = eye + ray * travelled;
  vec2 e = vec2(0.002, 0.0);
  vec3 n = normalize(vec3(shape(p + e.xyy) - shape(p - e.xyy), shape(p + e.yxy) - shape(p - e.yxy), shape(p + e.yyx) - shape(p - e.yyx)));
  vec3 c = room(reflect(ray, n));
  c = mix(c, vec3(0.8, 0.95, 1.0), pow(1.0 - max(dot(n, -ray), 0.0), 3.0) * 0.5); // bright rim
  color = vec4(c * edge, edge);
}`;

/** Gets a canvas ready. Returns its draw function, or null if this computer can't do it (then we just skip it). */
export function liquidChrome(canvas: HTMLCanvasElement): ((seconds: number) => void) | null {
  const draw = shaderCanvas(canvas, SHADER);
  return draw && ((seconds) => draw(seconds + 10)); // + 10: the blobs look nicest from there on
}
