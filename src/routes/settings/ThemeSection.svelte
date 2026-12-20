<!--
  ThemeSection.svelte — the "Theme" box on the Settings page.

  On top: one card per theme (Default, Early Web, Y2K, Frutiger Aero). They
  come from SKINS in src/lib/theme/skins/skins.ts, so a new theme added there
  shows up here by itself. The little pictures are in SkinPreview.svelte.

  Below that, it depends on the theme:
    * Default has colors to choose: Light, Dark and Custom. Custom opens an
      editor where you can make, rename, recolor and delete your own presets.
      Changes save automatically.
    * The others have their own colors, and a switch for moving decorations.

  All the real work (saving, loading, switching) happens in
  src/lib/theme/themeManager.svelte.ts. This file is just the buttons
  and pickers that call it.
-->
<script lang="ts">
  import { theme } from "$lib/theme/themeManager.svelte";
  import { COLOR_TOKENS, type ColorKey } from "$lib/theme/colorTokens";
  import { DARK_PRESET, LIGHT_PRESET } from "$lib/theme/builtInPresets";
  import { SKINS } from "$lib/theme/skins/skins";
  import SkinPreview from "./SkinPreview.svelte";

  // $derived = a value that recalculates by itself when what it reads changes.
  // Is a custom preset active right now? (controls which button is lit up
  // and whether the editor is shown)
  const customActive = $derived(theme.isCustom(theme.activeId));

  // The preset being edited (only meaningful when customActive is true).
  const editing = $derived(theme.activePreset);

  // Deleting is two clicks: the first click arms it, the second actually deletes.
  // This stops you from losing a preset by accident.
  let confirmingDelete = $state(false);

  // Small helper to check text like "#a1b2c3" before saving it as a color.
  function isValidHex(value: string): boolean {
    return /^#[0-9a-fA-F]{6}$/.test(value);
  }

  // Called when you type in a hex text box. Only saves once it's a full, valid color.
  function onHexTyped(key: ColorKey, value: string) {
    const withHash = value.startsWith("#") ? value : `#${value}`;
    if (isValidHex(withHash)) theme.setColor(editing.id, key, withHash.toLowerCase());
  }

  function deleteClicked() {
    if (confirmingDelete) {
      theme.remove(editing.id);
      confirmingDelete = false;
    } else {
      confirmingDelete = true;
    }
  }

  // Selecting another preset cancels a half-finished delete.
  function selectPreset(id: string) {
    confirmingDelete = false;
    theme.select(id);
  }
</script>

<section class="card ui-panel">
  <h2>Theme</h2>
  <p class="muted">Pick a whole new look for the app.</p>

  <!-- One card per theme, with a tiny picture of it. -->
  <div class="skins">
    {#each SKINS as skin (skin.id)}
      <button
        class="skin-card flat"
        class:selected={theme.skinId === skin.id}
        aria-pressed={theme.skinId === skin.id}
        onclick={() => {
          confirmingDelete = false;
          theme.selectSkin(skin.id);
        }}
      >
        <SkinPreview skin={skin.id} />
        <span class="skin-text">
          <strong>{skin.name}</strong>
          <span class="muted small">{skin.years}</span>
        </span>
      </button>
    {/each}
  </div>

  <p class="about">{theme.skin.description}</p>

  {#if theme.skin.colors}
    <!-- This theme brings its own colors, so there's only the animation switch. -->
    <div class="motion">
      <div>
        <strong id="motion-label">Moving decorations</strong>
        <p class="muted small">Animations in the background. Switch them off if they distract you or slow down your computer.</p>
      </div>
      <button
        class="switch ui-switch flat"
        class:on={theme.motion}
        role="switch"
        aria-checked={theme.motion}
        aria-labelledby="motion-label"
        onclick={() => theme.setMotion(!theme.motion)}
      >
        <span class="knob"></span>
      </button>
    </div>
  {:else}
    <!-- The three color buttons. Each one shows a mini preview of its colors. -->
    <div class="modes">
      {#each [LIGHT_PRESET, DARK_PRESET] as preset}
        <button
          class="mode"
          class:selected={theme.activeId === preset.id}
          onclick={() => selectPreset(preset.id)}
        >
          <span class="swatches">
            <span style:background={preset.colors.background}></span>
            <span style:background={preset.colors.surface}></span>
            <span style:background={preset.colors.accent}></span>
          </span>
          {preset.name}
        </button>
      {/each}

      <button class="mode" class:selected={customActive} onclick={() => theme.openCustom()}>
        <span class="swatches rainbow"></span>
        Custom
      </button>
    </div>

    <!-- The editor only appears when a custom preset is active. -->
    {#if customActive}
      <div class="editor">
        <!-- Your saved presets, as clickable chips. -->
        <div class="preset-row">
          {#each theme.customPresets as preset (preset.id)}
            <button
              class="chip"
              class:selected={preset.id === theme.activeId}
              onclick={() => selectPreset(preset.id)}
            >
              <span class="chip-dot" style:background={preset.colors.accent}></span>
              {preset.name}
            </button>
          {/each}
          <button class="chip new" onclick={() => theme.createPreset()}>+ New preset</button>
        </div>

        <!-- Name + delete for the preset being edited. -->
        <div class="name-row">
          <label>
            <span class="muted">Preset name</span>
            <input
              type="text"
              value={editing.name}
              oninput={(e) => theme.rename(editing.id, e.currentTarget.value)}
              onblur={(e) => {
                // Don't allow an empty name.
                if (!e.currentTarget.value.trim()) theme.rename(editing.id, "Untitled");
              }}
            />
          </label>
          <button class="danger" class:armed={confirmingDelete} onclick={deleteClicked}>
            {confirmingDelete ? "Click again to delete" : "Delete preset"}
          </button>
        </div>

        <!-- One row per color token. Comes from COLOR_TOKENS, so adding a
             token there automatically adds a picker here. -->
        <div class="color-grid">
          {#each COLOR_TOKENS as token}
            <div class="color-row">
              <!-- The native color picker. `oninput` fires continuously while dragging. -->
              <input
                type="color"
                value={editing.colors[token.key]}
                oninput={(e) => theme.setColor(editing.id, token.key, e.currentTarget.value)}
              />
              <div class="color-label">
                <span>{token.label}</span>
                <span class="muted small">{token.hint}</span>
              </div>
              <input
                type="text"
                class="hex"
                value={editing.colors[token.key]}
                maxlength="7"
                oninput={(e) => onHexTyped(token.key, e.currentTarget.value)}
              />
            </div>
          {/each}
        </div>

        <p class="muted small">Changes save automatically.</p>
      </div>
    {/if}
  {/if}
</section>

<style>
  .card {
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: calc(var(--radius) * 1.5);
    padding: 22px 24px;
  }
  h2 {
    margin: 0 0 2px;
    font-size: 1.1rem;
  }
  .muted {
    color: var(--color-text-muted);
    margin: 0;
  }
  .small {
    font-size: 0.82rem;
  }

  /* ---- Theme cards ---- */
  .skins {
    display: grid;
    /* four next to each other, or two when the window is narrow */
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
    gap: 12px;
    margin-top: 16px;
  }
  .skin-card {
    display: flex;
    flex-direction: column;
    padding: 0;
    overflow: hidden;
    text-align: left;
    background: var(--color-background);
  }
  .skin-card.selected {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 1px var(--color-accent);
  }
  .skin-text {
    display: flex;
    flex-direction: column;
    padding: 8px 12px 10px;
    line-height: 1.35;
  }
  .about {
    margin: 14px 0 0;
  }

  /* ---- The "Moving decorations" switch ---- */
  .motion {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 20px;
    margin-top: 16px;
    padding-top: 16px;
    border-top: 1px solid var(--color-border);
  }
  .switch {
    position: relative;
    flex-shrink: 0;
    width: 48px;
    height: 26px;
    padding: 0;
    border-radius: 999px;
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    transition: transform 0.2s;
  }
  .switch.on .knob {
    transform: translateX(22px);
  }

  /* ---- Light / Dark / Custom buttons ---- */
  .modes {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
    margin-top: 12px;
  }
  .mode {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 10px;
    padding: 14px;
    font-weight: 600;
  }
  .mode.selected {
    border-color: var(--color-accent);
    box-shadow: 0 0 0 1px var(--color-accent);
  }
  /* The three little color stripes inside each mode button. */
  .swatches {
    display: flex;
    width: 100%;
    height: 34px;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid var(--color-border);
  }
  .swatches span {
    flex: 1;
  }
  .swatches.rainbow {
    background: linear-gradient(90deg, #c8102e, #e8a33d, #3fae6a, #3a7bd5, #8e44ad);
  }

  /* ---- Custom editor ---- */
  .editor {
    margin-top: 22px;
    padding-top: 20px;
    border-top: 1px solid var(--color-border);
    display: flex;
    flex-direction: column;
    gap: 18px;
  }

  .preset-row {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 5px 12px;
    border-radius: 999px;
    font-size: 0.9rem;
  }
  .chip.selected {
    border-color: var(--color-accent);
    background: var(--color-background);
  }
  .chip.new {
    border-style: dashed;
    color: var(--color-text-muted);
  }
  .chip-dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
  }

  .name-row {
    display: flex;
    align-items: flex-end;
    gap: 12px;
  }
  .name-row label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    flex: 1;
    font-size: 0.85rem;
  }
  .danger.armed {
    background: var(--color-accent);
    border-color: var(--color-accent);
    color: var(--color-on-accent);
  }

  .color-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
    gap: 10px;
  }
  .color-row {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    background: var(--color-background);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  /* Restyle the native color picker into a rounded square. */
  input[type="color"] {
    width: 36px;
    height: 36px;
    padding: 0;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    background: none;
    cursor: pointer;
  }
  input[type="color"]::-webkit-color-swatch-wrapper {
    padding: 0;
  }
  input[type="color"]::-webkit-color-swatch {
    border: none;
    border-radius: 5px;
  }
  .color-label {
    display: flex;
    flex-direction: column;
    flex: 1;
    line-height: 1.25;
  }
  .hex {
    width: 88px;
    font-family: Consolas, "Cascadia Mono", monospace;
    font-size: 0.85rem;
  }
</style>
