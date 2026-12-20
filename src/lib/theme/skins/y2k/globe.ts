// =====================================================================
//  globe.ts — a spinning wireframe planet, as seen on every website in 2001
// =====================================================================
//
// A globe made of lines. Every point on it has a position in 3D (x, y, z).
// To spin it we rotate x and z a little more each frame; to draw it we just
// ignore z (how far away it is) and use it to make the back side fainter.

const TILT = 0.42; // leaning over a bit, like Earth

export function drawGlobe(ctx: CanvasRenderingContext2D, size: number, time: number): void {
  const center = size / 2;
  const radius = size * 0.33;
  const spin = time * 0.22;
  ctx.clearRect(0, 0, size, size);
  ctx.lineCap = "round";

  /** Latitude & longitude (in radians) → a spot on the canvas, plus its depth from -1 (back) to 1 (front). */
  const place = (lat: number, lon: number, r = radius) => {
    const x = Math.cos(lat) * Math.sin(lon + spin);
    const y = Math.sin(lat);
    const z = Math.cos(lat) * Math.cos(lon + spin);
    return {
      x: center + (x * Math.cos(TILT) - y * Math.sin(TILT)) * r,
      y: center - (x * Math.sin(TILT) + y * Math.cos(TILT)) * r,
      depth: z,
    };
  };

  /** Draws a curve in short pieces, so each piece can be bright (front) or faint (back). */
  const curve = (at: (t: number) => { x: number; y: number; depth: number }, color: string, width: number) => {
    const pieces = 48;
    let from = at(0);
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    for (let i = 1; i <= pieces; i++) {
      const to = at(i / pieces);
      ctx.globalAlpha = to.depth > 0 ? 0.3 + to.depth * 0.6 : 0.12;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
      from = to;
    }
  };

  // A soft glow behind it
  const glow = ctx.createRadialGradient(center, center, radius * 0.2, center, center, radius * 1.25);
  glow.addColorStop(0, "rgb(0 170 255 / 0.28)");
  glow.addColorStop(1, "rgb(0 170 255 / 0)");
  ctx.globalAlpha = 1;
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  // The grid: lines around (latitude) and lines from pole to pole (longitude)
  const full = Math.PI * 2;
  for (let i = -4; i <= 4; i++) curve((t) => place((i / 5) * (Math.PI / 2), t * full), "#25e6ff", i === 0 ? 2.4 : 1.2);
  for (let i = 0; i < 12; i++) curve((t) => place((t - 0.5) * Math.PI, (i / 12) * full), "#25e6ff", 1.2);

  // Glowing dots for "cities" that are very busy sending each other MP3s
  const cities = [[0.7, 0.2], [0.6, 1.9], [-0.4, 2.6], [0.2, 3.7], [0.9, 4.4], [-0.6, 5.2], [0.1, 5.9]];
  cities.forEach(([lat, lon], i) => {
    const p = place(lat, lon);
    if (p.depth < 0) return;
    ctx.globalAlpha = 0.5 + 0.5 * Math.sin(time * 4 + i * 2) ** 2;
    ctx.fillStyle = "#b6ff1f";
    ctx.beginPath();
    ctx.arc(p.x, p.y, size * 0.008, 0, full);
    ctx.fill();
    // An arc jumping to the next city
    const [lat2, lon2] = cities[(i + 1) % cities.length];
    curve((t) => place(lat + (lat2 - lat) * t, lon + (lon2 - lon) * t, radius * (1 + Math.sin(t * Math.PI) * 0.22)), "#b6ff1f", 1.4);
  });

  // Rings flying around it, each with a little satellite
  for (const [scale, squash, speed, color] of [[1.38, 0.3, 0.7, "#ff8a1f"], [1.5, -0.36, -0.5, "#7fd8ff"]] as const) {
    const ring = (t: number) => {
      const a = t * full;
      const x = Math.cos(a) * radius * scale;
      const y = Math.sin(a) * radius * scale * Math.abs(squash);
      const lean = squash * 1.3;
      return { x: center + x * Math.cos(lean) - y * Math.sin(lean), y: center + x * Math.sin(lean) + y * Math.cos(lean), depth: Math.sin(a) };
    };
    curve(ring, color, 1.6);
    const satellite = ring((((time * speed) / full) % 1) + 1);
    ctx.globalAlpha = satellite.depth > 0 ? 1 : 0.35;
    ctx.fillStyle = color;
    ctx.fillRect(satellite.x - size * 0.009, satellite.y - size * 0.009, size * 0.018, size * 0.018);
  }
  ctx.globalAlpha = 1;
}
