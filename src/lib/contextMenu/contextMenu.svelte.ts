// =====================================================================
//  contextMenu.svelte.ts — our own right-click menu, usable anywhere
// =====================================================================
//
// How it works:
//   1. Something gets right-clicked. Its `oncontextmenu` handler calls
//      showContextMenu(event, [...items]) with the options that make sense for it.
//   2. That stores the items + mouse position here.
//   3. <ContextMenu /> (in the main layout) sees the change and draws the menu.
//   4. Clicking an option runs its `action` and closes the menu.
//
// Example, on any element:
//
//     <div oncontextmenu={(e) => showContextMenu(e, [
//       { label: "Play", action: () => play() },
//       { separator: true },
//       { label: "Delete", danger: true, action: () => remove() },
//     ])}>
//
// The Windows menu (Refresh / Save as / Print) is switched off for the
// whole app in +layout.svelte, except inside text boxes so copy/paste still works.

/** One clickable option. */
export interface MenuAction {
  label: string;
  action?: () => void | Promise<void>; // what happens when clicked
  disabled?: boolean; // greyed out and not clickable
  danger?: boolean; // shown in the accent color, for destructive things
  hint?: string; // small grey text on the right, like a shortcut "Enter"
  children?: MenuItem[]; // a sub-menu that opens to the side when hovered
}

/** A thin line to group options. */
export interface MenuSeparator {
  separator: true;
}

export type MenuItem = MenuAction | MenuSeparator;

/** Tells a separator apart from an action. */
export function isSeparator(item: MenuItem): item is MenuSeparator {
  return "separator" in item;
}

class ContextMenuState {
  open = $state(false);
  x = $state(0); // where the mouse was, in pixels from the window's left
  y = $state(0); // ...and from the window's top
  items = $state<MenuItem[]>([]);

  show(x: number, y: number, items: MenuItem[]) {
    this.x = x;
    this.y = y;
    this.items = items;
    this.open = items.length > 0;
  }

  close() {
    this.open = false;
  }
}

export const contextMenu = new ContextMenuState();

/**
 * Open the menu at the mouse position.
 * Call this from an `oncontextmenu` handler.
 */
export function showContextMenu(event: MouseEvent, items: MenuItem[]): void {
  event.preventDefault(); // don't show the Windows menu
  event.stopPropagation(); // don't let a parent element open ITS menu too
  contextMenu.show(event.clientX, event.clientY, items);
}
