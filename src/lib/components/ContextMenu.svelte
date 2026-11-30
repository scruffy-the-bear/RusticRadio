<!--
  ContextMenu.svelte — shows the right-click menu when one is open.
  Lives once in +layout.svelte; the actual list is drawn by MenuList.svelte.

  Closes when you: click outside it, press Esc, scroll, resize the window,
  or switch to another app.
-->
<script lang="ts">
  import MenuList from "./MenuList.svelte";
  import { contextMenu } from "$lib/contextMenu/contextMenu.svelte";

  /** True if the event happened inside a menu. */
  function insideMenu(e: Event): boolean {
    return e.target instanceof Element && !!e.target.closest(".menu");
  }
</script>

<!-- <svelte:window> listens to events on the whole window. -->
<svelte:window
  onpointerdown={(e) => contextMenu.open && !insideMenu(e) && contextMenu.close()}
  onwheel={(e) => contextMenu.open && !insideMenu(e) && contextMenu.close()}
  onkeydown={(e) => e.key === "Escape" && contextMenu.close()}
  onresize={() => contextMenu.close()}
  onblur={() => contextMenu.close()}
/>

{#if contextMenu.open}
  <!-- {#key} makes a fresh menu each time, even when right-clicking again while one is open -->
  {#key contextMenu.items}
    <MenuList items={contextMenu.items} x={contextMenu.x} y={contextMenu.y} />
  {/key}
{/if}
