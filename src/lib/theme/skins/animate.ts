// =====================================================================
//  animate.ts — runs a drawing function again and again, but politely
// =====================================================================
//
// Skins use this for moving pictures on a <canvas>. It:
//   * never draws more often than `fps` times per second (the decorations
//     don't need 60, and this leaves your computer free for other things),
//   * stops by itself while the window is hidden or minimized (that's how
//     requestAnimationFrame works),
//   * draws a single still picture when `motion` is false.
//
// Returns a function that stops it. In a component:
//     $effect(() => animate(24, motion, (time) => { ...draw... }));

export function animate(fps: number, motion: boolean, draw: (seconds: number) => void): () => void {
  if (!motion) {
    draw(0);
    return () => {};
  }
  let frame = 0; // the id of the next scheduled drawing, so we can cancel it
  let last = -Infinity;
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick); // ask to be called again next frame
    if (now - last < 1000 / fps - 2) return; // too soon, skip this one
    last = now;
    draw(now / 1000);
  };
  frame = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(frame);
}
