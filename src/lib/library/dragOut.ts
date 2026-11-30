// =====================================================================
//  dragOut.ts — dragging audio files OUT of the window into other apps
// =====================================================================
//
// A web page can't normally hand real files to another program. But a
// video editor like DaVinci Resolve accepts files dragged in from File
// Explorer, so we ask Windows to start the same kind of drag that File
// Explorer does. The `tauri-plugin-drag` plugin (switched on in
// src-tauri/src/lib.rs) does that part in Rust.
//
// It's a COPY drag: the other app gets the file's location, and your
// files are never moved or changed.
//
// We call the plugin's command directly with invoke(), the same way our
// own commands are called. Its name is "plugin:drag|start_drag".

import { Channel, invoke } from "@tauri-apps/api/core";

/** What the plugin reports when the drag ends. */
interface DragEnded {
  result: "Dropped" | "Cancel";
}

/**
 * Starts a real operating-system drag of these files. Call it while the
 * left mouse button is still held down; the drag follows the mouse until
 * it's let go. Resolves once the files are dropped (or the drag is cancelled).
 *
 * `label` is drawn on the little picture that follows the mouse, e.g. "♫ 3 sounds".
 * Returns true if the files were dropped somewhere.
 */
export async function dragFilesOut(paths: string[], label: string): Promise<boolean> {
  // A Channel is a one-way pipe from Rust back to us, for the "drag ended" message.
  let dropped = false;
  const onEvent = new Channel<DragEnded>();
  onEvent.onmessage = (event) => {
    dropped = event.result === "Dropped";
  };

  await invoke("plugin:drag|start_drag", {
    item: paths, // a plain list of file paths = "drag these files"
    image: dragPicture(label),
    options: { mode: "copy" }, // copy, never move!
    onEvent,
  });
  return dropped;
}

/**
 * Draws the small picture shown next to the mouse during the drag:
 * a rounded label in the theme's accent color. Returned as a PNG
 * "data URL" (the picture's bytes written as text), which the plugin accepts.
 */
function dragPicture(label: string): string {
  const scale = window.devicePixelRatio || 1; // sharp on high-DPI screens
  const styles = getComputedStyle(document.documentElement);
  const accent = styles.getPropertyValue("--color-accent").trim() || "#888";
  const onAccent = styles.getPropertyValue("--color-on-accent").trim() || "#fff";

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = `600 ${13 * scale}px system-ui, sans-serif`;
  ctx.font = font;
  const width = Math.ceil(ctx.measureText(label).width + 28 * scale);
  const height = Math.ceil(30 * scale);
  canvas.width = width;
  canvas.height = height;

  // (Changing the canvas size resets its settings, so set the font again.)
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.roundRect(0, 0, width, height, height / 2);
  ctx.fill();
  ctx.font = font;
  ctx.fillStyle = onAccent;
  ctx.textBaseline = "middle";
  ctx.fillText(label, 14 * scale, height / 2);

  return canvas.toDataURL("image/png");
}
