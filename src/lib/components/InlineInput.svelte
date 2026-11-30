<!--
  InlineInput.svelte — a small text box that appears in place, for typing a
  name (like renaming a file in File Explorer).

    Enter        → save
    Esc          → cancel
    click away   → save (if you typed something), otherwise cancel
-->
<script lang="ts">
  import { onMount, untrack } from "svelte";

  interface Props {
    value?: string; // starting text (for renaming)
    placeholder?: string;
    onsubmit: (value: string) => void; // called with the typed text
    oncancel: () => void;
  }
  let { value = "", placeholder = "", onsubmit, oncancel }: Props = $props();

  let input: HTMLInputElement;
  // Copy the starting text ONCE. untrack() tells Svelte that's on purpose:
  // we don't want typing to be overwritten if `value` changes later.
  let text = $state(untrack(() => value));
  let done = false; // makes sure we only submit/cancel once

  // Focus the box and select its text as soon as it appears.
  onMount(() => {
    input.focus();
    input.select();
  });

  function finish(save: boolean) {
    if (done) return;
    done = true;
    if (save && text.trim()) onsubmit(text.trim());
    else oncancel();
  }
</script>

<input
  bind:this={input}
  bind:value={text}
  type="text"
  class="inline-input"
  {placeholder}
  onkeydown={(e) => {
    if (e.key === "Enter") finish(true);
    else if (e.key === "Escape") finish(false);
    e.stopPropagation(); // don't let page shortcuts (like Ctrl+A) react while typing
  }}
  onblur={() => finish(true)}
/>

<style>
  .inline-input {
    width: 100%;
    padding: 4px 8px;
    font-size: 0.9rem;
  }
</style>
