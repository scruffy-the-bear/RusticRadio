<!--
  MenuList.svelte — draws ONE list of menu options (the main menu or a sub-menu).

  It's "recursive": when an option has a sub-menu, this component draws
  another MenuList for it. That's how sub-menus inside sub-menus work for free.

  Keyboard: ↑/↓ move, Enter clicks, → opens a sub-menu, ← closes it, Esc closes everything.
-->
<script lang="ts">
  import { onMount } from "svelte";
  import MenuList from "./MenuList.svelte"; // a component can use itself!
  import { contextMenu, isSeparator, type MenuAction, type MenuItem } from "$lib/contextMenu/contextMenu.svelte";

  interface Props {
    items: MenuItem[];
    x: number; // where to try to put the left edge
    y: number; // where to try to put the top edge
    flipX?: number; // for sub-menus: where to go instead if there's no room on the right
    onBack?: () => void; // for sub-menus: called when ← is pressed
  }
  let { items, x, y, flipX, onBack }: Props = $props();

  let el: HTMLDivElement; // the menu box itself (filled in by bind:this)
  let left = $state(0);
  let top = $state(0);
  // Keep the menu see-through until it's positioned, to avoid a flicker.
  // (Opacity, not visibility: hidden, because hidden things can't receive keyboard focus.)
  let measured = $state(false);

  // Which option's sub-menu is open, and where to draw it.
  let openSub = $state<{ index: number; x: number; y: number; flipX: number } | null>(null);

  // Keep the menu fully inside the window. If it would go off the right or
  // bottom edge, slide it back (or flip a sub-menu to the left side).
  $effect(() => {
    const box = el.getBoundingClientRect();
    const margin = 4;
    let l = x;
    if (l + box.width > window.innerWidth - margin) {
      l = flipX !== undefined ? flipX - box.width : window.innerWidth - box.width - margin;
    }
    left = Math.max(margin, l);
    top = Math.max(margin, Math.min(y, window.innerHeight - box.height - margin));
    measured = true;
  });

  // Focus the first option so the keyboard works straight away.
  onMount(() => buttons()[0]?.focus());

  /** All clickable buttons in THIS list (not in sub-menus). */
  function buttons(): HTMLButtonElement[] {
    return [...el.querySelectorAll<HTMLButtonElement>(":scope > button:not(:disabled)")];
  }

  function openSubFor(index: number, button: HTMLElement) {
    const r = button.getBoundingClientRect();
    openSub = { index, x: r.right - 2, y: r.top - 5, flipX: r.left + 2 };
  }

  function choose(item: MenuAction, index: number, button: HTMLElement) {
    if (item.disabled) return;
    if (item.children) {
      openSubFor(index, button);
      return;
    }
    contextMenu.close();
    item.action?.();
  }

  function onKeydown(e: KeyboardEvent) {
    const list = buttons();
    const i = list.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") list[(i + 1) % list.length]?.focus();
    else if (e.key === "ArrowUp") list[(i - 1 + list.length) % list.length]?.focus();
    else if (e.key === "ArrowRight" && i !== -1) list[i].dispatchEvent(new MouseEvent("click"));
    else if (e.key === "ArrowLeft" && onBack) onBack();
    else return; // not our key: let it through
    e.preventDefault();
    e.stopPropagation(); // a sub-menu handles its own keys; don't also move the parent
  }
</script>

<div
  bind:this={el}
  class="menu ui-menu"
  role="menu"
  tabindex="-1"
  style:left="{left}px"
  style:top="{top}px"
  style:opacity={measured ? 1 : 0}
  onkeydown={onKeydown}
>
  {#each items as item, index}
    {#if isSeparator(item)}
      <div class="separator" role="separator"></div>
    {:else}
      <button
        class="flat"
        role="menuitem"
        class:danger={item.danger}
        class:open={openSub?.index === index}
        disabled={item.disabled}
        aria-haspopup={item.children ? "menu" : undefined}
        onclick={(e) => choose(item, index, e.currentTarget)}
        onpointerenter={(e) => {
          // Hovering an option with a sub-menu opens it; hovering anything else closes it.
          if (item.children && !item.disabled) openSubFor(index, e.currentTarget);
          else openSub = null;
        }}
      >
        <span class="label">{item.label}</span>
        {#if item.hint}<span class="hint">{item.hint}</span>{/if}
        {#if item.children}<span class="arrow">›</span>{/if}
      </button>
    {/if}
  {/each}

  {#if openSub}
    {@const parent = items[openSub.index] as MenuAction}
    <!-- {#key} rebuilds the sub-menu when you move to a different option -->
    {#key openSub.index}
      <MenuList
        items={parent.children ?? []}
        x={openSub.x}
        y={openSub.y}
        flipX={openSub.flipX}
        onBack={() => {
          // Close the sub-menu and put focus back on the option that opened it.
          // (Each item draws exactly one element, so item #index is child #index.)
          const index = openSub?.index ?? 0;
          openSub = null;
          (el.children[index] as HTMLElement | undefined)?.focus();
        }}
      />
    {/key}
  {/if}
</div>

<style>
  .menu {
    position: fixed; /* positioned relative to the window, not the page */
    z-index: 1000; /* above everything else */
    min-width: 200px;
    max-width: 320px;
    max-height: 70vh; /* long lists (like many tags) scroll instead of running off-screen */
    overflow-y: auto;
    padding: 5px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
    box-shadow: 0 12px 32px rgb(0 0 0 / 0.45);
    outline: none;
  }

  button {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 6px 10px;
    text-align: left;
    font-size: 0.9rem;
    background: transparent;
    border: none;
    border-radius: 5px;
  }
  button:hover:not(:disabled),
  button:focus-visible,
  button.open {
    background: var(--color-surface-hover);
    outline: none;
  }
  button:disabled {
    color: var(--color-text-muted);
    opacity: 0.5;
    cursor: default;
  }
  button.danger {
    color: var(--color-accent);
  }

  .label {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hint,
  .arrow {
    color: var(--color-text-muted);
    font-size: 0.8rem;
  }
  .arrow {
    font-size: 1.1rem;
    line-height: 1;
  }

  .separator {
    height: 1px;
    margin: 4px 6px;
    background: var(--color-border);
  }
</style>
