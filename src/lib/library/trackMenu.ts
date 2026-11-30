// =====================================================================
//  trackMenu.ts — the right-click menu for a track (or the selection)
// =====================================================================
//
// The song list (Music) and the sound grid (Sound Effects) show almost
// the same menu, so it's built here once. A page can add its own items:
//   top    at the very top        (Sound Effects: "Edit in SFX Editor")
//   extra  after the tag options  (Music: "Show only this artist")

import { revealItemInDir } from "@tauri-apps/plugin-opener";
import { showContextMenu, type MenuItem } from "$lib/contextMenu/contextMenu.svelte";
import type { AudioLibrary } from "./audioLibrary.svelte";
import type { Track } from "./api";

export function openTrackMenu(
  e: MouseEvent,
  lib: AudioLibrary,
  track: Track,
  { top = [], extra = [] }: { top?: MenuItem[]; extra?: MenuItem[] } = {},
): void {
  lib.selectIfNotSelected(track.id);
  const selection = lib.selectedTracks;
  const count = selection.length;
  const many = count > 1;
  const allFavorite = selection.every((t) => lib.isFavorite(t));

  // "Add tag" opens a sub-menu of categories, each with a sub-menu of its tags.
  const addTagMenu: MenuItem[] = lib.tagGroups.map(({ category, tags }) => ({
    label: category.name,
    children: tags.length
      ? tags.map((tag) => ({ label: tag.name, action: () => lib.tagTracks([...lib.selectedIds], tag.id) }))
      : [{ label: "No tags yet (right-click the category to add one)", disabled: true }],
  }));

  showContextMenu(e, [
    ...(top.length ? [...top, { separator: true } as const] : []),
    {
      label: many ? `Play ${lib.count(count, "selected")}` : "Play",
      hint: many ? undefined : "Double-click",
      action: () => (many ? lib.playSelection() : lib.play(track.id)),
    },
    { label: "Play next", action: () => lib.playSelectionNext() },
    { label: "Add to queue", action: () => lib.queueSelection() },
    { separator: true },
    {
      label: allFavorite ? "Remove from favorites" : "Add to favorites",
      action: () => lib.setSelectionFavorite(!allFavorite),
    },
    {
      label: "Add tag",
      disabled: addTagMenu.length === 0,
      children: addTagMenu,
    },
    {
      label: "Remove tag",
      disabled: lib.selectionTags.length === 0,
      // A sub-menu listing every tag on the selected files.
      children: lib.selectionTags.map(({ tag, count: has }) => ({
        label: lib.tagLabel(tag),
        hint: has < count ? `${has}/${count}` : undefined,
        action: () => lib.untagSelection(tag.id),
      })),
    },
    // `...extra` spreads the page's own items into the list right here.
    ...(extra.length ? [{ separator: true } as const, ...extra] : []),
    { separator: true },
    {
      label: "Show in File Explorer",
      disabled: many, // only makes sense for one file
      action: () => revealItemInDir(track.path),
    },
    {
      label: many ? `Copy ${count} file paths` : "Copy file path",
      action: () => navigator.clipboard.writeText(selection.map((t) => t.path).join("\n")),
    },
    { separator: true },
    {
      // Removes it from the app only. The file stays on your computer.
      label: many ? `Remove ${count} from app…` : "Remove from app…",
      hint: "Del",
      danger: true,
      action: () => lib.removeSelection(),
    },
  ]);
}
