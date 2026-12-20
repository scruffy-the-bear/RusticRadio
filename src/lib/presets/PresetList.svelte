<!--
  PresetList.svelte — the row of preset buttons, plus Save / Update / Revert.

  Click a preset to use it. Right-click for more.
  Every preset can be updated and deleted EXCEPT Default, which always
  stays as "no effect". Built-in presets you've changed can be restored to
  how they came with the app, and deleted ones can be brought back.

  Used by both the Equalizer and the SFX Editor: each passes in its own
  PresetBank (`bank`). Drawing only; the real work is in presetBank.svelte.ts.

  `generics="S"` means this component works with any settings shape S,
  just like the PresetBank<S> it's given.
-->
<script lang="ts" generics="S">
  import { confirm } from "@tauri-apps/plugin-dialog";
  import { showContextMenu } from "$lib/contextMenu/contextMenu.svelte";
  import InlineInput from "$lib/components/InlineInput.svelte";
  import type { Preset, PresetBank } from "./presetBank.svelte";

  let { bank }: { bank: PresetBank<S> } = $props();

  /** Which preset is being renamed, or "new" while typing a name for a new one. */
  let naming = $state<string | null>(null);

  const canUpdateActive = $derived(bank.canChange(bank.activeId));

  async function remove(preset: Preset<S>) {
    const message = preset.builtIn
      ? `Delete the preset "${preset.name}"?

It came with the app, so you can bring it back later with "Restore deleted presets".`
      : `Delete the preset "${preset.name}"?

This can't be undone.`;
    const ok = await confirm(message, {
      title: "Delete preset",
      kind: "warning",
      okLabel: "Delete",
      cancelLabel: "Cancel",
    });
    if (ok) bank.remove(preset.id);
  }

  function menu(e: MouseEvent, preset: Preset<S>) {
    showContextMenu(e, [
      { label: "Use this preset", action: () => bank.select(preset.id) },
      { label: "Duplicate", action: () => bank.duplicate(preset.id) },
      {
        // Saves the sliders as they are now into this preset.
        label: "Save current sliders into it",
        disabled: !bank.canChange(preset.id),
        action: () => bank.updateWithCurrent(preset.id),
      },
      { separator: true },
      // Built-in names stay fixed, so they're always recognisable.
      { label: "Rename", disabled: preset.builtIn, action: () => void (naming = preset.id) },
      ...(preset.edited ? [{ label: "Restore original settings", action: () => bank.restoreOriginal(preset.id) }] : []),
      {
        label: preset.id === bank.defaultPreset.id ? "Default can't be deleted" : "Delete",
        danger: true,
        disabled: !bank.canChange(preset.id),
        action: () => remove(preset),
      },
    ]);
  }
</script>

<section>
  <div class="presets">
    {#each bank.allPresets as preset (preset.id)}
      {#if naming === preset.id}
        <div class="naming">
          <InlineInput
            value={preset.name}
            onsubmit={(name) => {
              naming = null;
              bank.rename(preset.id, name);
            }}
            oncancel={() => (naming = null)}
          />
        </div>
      {:else}
        <button
          class="preset ui-pill"
          class:active={preset.id === bank.activeId}
          class:custom={!preset.builtIn}
          onclick={() => bank.select(preset.id)}
          oncontextmenu={(e) => menu(e, preset)}
          title={preset.id === bank.defaultPreset.id
            ? "No effect. This one can't be changed."
            : preset.edited
              ? "Built-in preset, changed by you (right-click to restore the original)"
              : preset.builtIn
                ? "Built-in preset (right-click for options)"
                : "Your preset (right-click to rename or delete)"}
        >
          {preset.name}
          {#if preset.id === bank.activeId && bank.modified}<span class="dot" title="Modified"></span>{/if}
        </button>
      {/if}
    {/each}
  </div>

  <!-- The actions row is always there (same height), so the sliders below never jump. -->
  <div class="actions">
    {#if naming === "new"}
      <div class="naming wide">
        <InlineInput
          placeholder="Name your preset, then press Enter"
          onsubmit={(name) => {
            naming = null;
            bank.saveAsNew(name);
          }}
          oncancel={() => (naming = null)}
        />
      </div>
    {:else}
      <span class="status">
        {#if bank.modified}
          <strong>{bank.activePreset.name}</strong> · modified
        {:else}
          Using <strong>{bank.activePreset.name}</strong>
        {/if}
      </span>
      <button class="primary" onclick={() => (naming = "new")}>Save as new preset</button>
      {#if canUpdateActive}
        <button onclick={() => bank.updateWithCurrent()} disabled={!bank.modified}>Update “{bank.activePreset.name}”</button>
      {/if}
      <button onclick={() => bank.revert()} disabled={!bank.modified}>Undo changes</button>
      {#if bank.hidden.length}
        <button class="link flat" onclick={() => bank.restoreDeleted()}>Restore deleted presets ({bank.hidden.length})</button>
      {/if}
    {/if}
  </div>
</section>

<style>
  .presets {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .preset {
    position: relative;
    border-radius: 999px; /* pill shape */
    padding: 7px 16px;
    background: var(--color-surface);
  }
  .preset.custom {
    border-style: dashed;
  }
  .preset.active {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-on-accent);
  }
  /* small dot = "you've moved sliders since picking this" */
  .dot {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-left: 6px;
    border-radius: 50%;
    background: currentColor;
    vertical-align: middle;
  }
  .naming {
    width: 180px;
  }
  .naming.wide {
    width: 320px;
  }
  .naming :global(input) {
    width: 100%;
  }

  .actions {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    margin-top: 12px;
  }
  .status {
    flex: 1;
    color: var(--color-text-muted);
  }
  .status strong {
    color: var(--color-text);
  }
  button.link {
    background: none;
    border: none;
    padding: 4px 2px;
    color: var(--color-text-muted);
    text-decoration: underline;
  }
  button.link:hover {
    color: var(--color-accent);
  }
  button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
