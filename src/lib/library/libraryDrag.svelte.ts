// =====================================================================
//  libraryDrag.svelte.ts — dragging tracks onto tags, files in, and files out
// =====================================================================
//
// Each library page (Music, Sound Effects) makes one of these, linked to
// its AudioLibrary. Three kinds of dragging are handled here:
//
// 1. TRACKS from the list/grid onto a TAG
//    We track the mouse ourselves with "pointer" events instead of the
//    browser's built-in drag & drop. On Windows, Tauri needs the built-in
//    kind switched OFF to receive file drops (#2), so we can't use both.
//
// 2. FILES / FOLDERS from File Explorer INTO the window
//    Tauri catches these and tells us where they were dropped, plus the
//    file paths. We find the tag under that spot and send it all to Rust.
//
// 3. TRACKS OUT of the window, into another app (only if the library's
//    `canDragOut` setting is on, i.e. the Sound Effects page)
//    A drag starts just like #1. If the mouse then leaves the window while
//    the button is still held, we hand the drag over to Windows as a real
//    file drag (see dragOut.ts), the same as dragging from File Explorer.
//    If you change your mind and bring it back onto a tag, that's a file
//    drop (#2), so the tag still works.
//
// Any element with a `data-tag-id="12"` attribute is a drop target.
// The tag panel adds that to every tag button (and to Favorites).

import { getCurrentWebview } from "@tauri-apps/api/webview";
import type { AudioLibrary } from "./audioLibrary.svelte";
import { dragFilesOut } from "./dragOut";

/** How far (in pixels) the mouse must move before a click becomes a drag. */
const DRAG_THRESHOLD = 6;

/** How close (in pixels) to the window's edge counts as "leaving the window". */
const EDGE = 4;

/**
 * The browser's "mouse left the page" signal only counts if the mouse was
 * last seen at least this close to an edge. The signal can arrive when the
 * mouse is still in the middle of the window, which used to hand the drag
 * to Windows before you reached a tag.
 */
const LEAVE_MARGIN = 40;

/** Which tag (if any) is at this point on screen? */
function tagIdAt(x: number, y: number): number | null {
  const element = document.elementFromPoint(x, y);
  const target = element?.closest<HTMLElement>("[data-tag-id]");
  return target ? Number(target.dataset.tagId) : null;
}

export class LibraryDrag {
  /** True while tracks are being dragged inside the window. */
  draggingTracks = $state(false);
  /** How many tracks are being dragged (for the little label by the cursor). */
  trackCount = $state(0);
  /** Where the mouse is, for the label. */
  x = $state(0);
  y = $state(0);

  /** True while files from File Explorer are being dragged over the window. */
  draggingFiles = $state(false);

  /** The tag under the mouse right now (highlighted in the panel), or null. */
  hoverTagId = $state<number | null>(null);

  private readonly lib: AudioLibrary;

  constructor(lib: AudioLibrary) {
    this.lib = lib;
  }

  // -------------------------------------------------------------------
  //  1 + 3. Dragging tracks (onto tags, or out of the window)
  // -------------------------------------------------------------------

  /**
   * Call from a track's `onpointerdown`. Nothing happens unless the mouse
   * then moves a few pixels with the button held, so normal clicks still work.
   */
  start(event: PointerEvent, trackId: number): void {
    if (event.button !== 0) return; // left button only
    const startX = event.clientX;
    const startY = event.clientY;
    let ids: number[] = [];

    // Arrow functions (`() => {}`) keep `this` pointing at this LibraryDrag.
    const onMove = (e: PointerEvent) => {
      if (!this.draggingTracks) {
        // Not dragging yet: has the mouse moved far enough?
        if (Math.hypot(e.clientX - startX, e.clientY - startY) < DRAG_THRESHOLD) return;
        // Start! Drag the whole selection, or just this track if it isn't selected.
        this.lib.selectIfNotSelected(trackId);
        ids = [...this.lib.selectedIds];
        this.draggingTracks = true;
        this.trackCount = ids.length;
        document.body.classList.add("dragging"); // shows the "grabbing" cursor everywhere
      }
      this.x = e.clientX;
      this.y = e.clientY;
      this.hoverTagId = tagIdAt(e.clientX, e.clientY);

      if (this.lib.config.canDragOut && isAtWindowEdge(e.clientX, e.clientY, EDGE)) handOver();
    };

    // The mouse left the window. (A backup for when a fast mouse jumps
    // past the edge between two pointermove events.) Ignored unless the mouse
    // was last seen near an edge, so it can't interrupt dragging onto a tag.
    const onLeave = () => {
      if (this.draggingTracks && this.lib.config.canDragOut && isAtWindowEdge(this.x, this.y, LEAVE_MARGIN)) handOver();
    };

    const stopListening = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.documentElement.removeEventListener("pointerleave", onLeave);
    };

    const endInWindowDrag = () => {
      this.draggingTracks = false;
      this.hoverTagId = null;
      document.body.classList.remove("dragging");
    };

    /** Let go of the mouse inside the window: tag them if it's over a tag. */
    const onUp = () => {
      stopListening();
      if (!this.draggingTracks) return; // it was just a click

      const tagId = this.hoverTagId;
      endInWindowDrag();

      // The browser may fire a "click" right after this, on whatever is under
      // the mouse (a tag, a row ...). Catch it before anything sees it.
      // `capture: true` means our listener runs FIRST, before the element's own.
      const swallow = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);

      if (tagId !== null) this.lib.tagTracks(ids, tagId);
    };

    /** The mouse reached the window's edge: hand the drag over to Windows. */
    const handOver = () => {
      // Windows takes over the mouse from here, so our own "mouse up" will
      // never arrive. Tidy up now instead.
      stopListening();
      endInWindowDrag();
      const paths = this.lib.tracks.filter((t) => ids.includes(t.id)).map((t) => t.path);
      dragFilesOut(paths, `♫ ${this.lib.count(paths.length)}`).catch((err) => {
        this.lib.message = `Couldn't drag the files out: ${err}`;
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    document.documentElement.addEventListener("pointerleave", onLeave);
  }

  // -------------------------------------------------------------------
  //  2. Dragging files in from File Explorer
  // -------------------------------------------------------------------

  /**
   * Starts listening for files dragged over the window.
   * Returns a function that stops listening (call it when the page closes).
   */
  async listenForFileDrops(): Promise<() => void> {
    try {
      return await getCurrentWebview().onDragDropEvent((event) => {
        const drop = event.payload;

        if (drop.type === "leave") {
          this.draggingFiles = false;
          this.hoverTagId = null;
          return;
        }

        // Tauri gives the position in real screen pixels; the page uses
        // "CSS pixels", which differ when Windows display scaling isn't 100%.
        const x = drop.position.x / window.devicePixelRatio;
        const y = drop.position.y / window.devicePixelRatio;

        if (drop.type === "enter" || drop.type === "over") {
          this.draggingFiles = true;
          this.hoverTagId = tagIdAt(x, y);
        } else if (drop.type === "drop") {
          const tagId = tagIdAt(x, y);
          this.draggingFiles = false;
          this.hoverTagId = null;
          // Our own files dragged out and straight back in, not onto a tag:
          // nothing to do (they're already in the library).
          const known = new Set(this.lib.tracks.map((t) => t.path));
          if (tagId === null && drop.paths.every((p) => known.has(p))) return;
          this.lib.importPaths(drop.paths, tagId);
        }
      });
    } catch {
      // Not running inside the app (e.g. a normal browser): nothing to listen to.
      return () => {};
    }
  }
}

/** Is the point (x, y) within `margin` pixels of the window's edge (or past it)? */
function isAtWindowEdge(x: number, y: number, margin: number): boolean {
  return x <= margin || y <= margin || x >= window.innerWidth - margin || y >= window.innerHeight - margin;
}
