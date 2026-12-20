<!--
  SFX Editor page — drop in one sound, change how it sounds, save a new copy.

  How to get a sound in:
    * drag an audio file from File Explorer onto this page
    * the "Open a file…" button
    * on the Sound Effects page, right-click a sound → "Edit in SFX Editor"

  This file only arranges the pieces:
    EditorWaveform.svelte   the before/after picture of the sound (this folder)
  Shared with the Equalizer:
    PresetList.svelte       preset buttons + Save / Update / Undo  (src/lib/presets/)
    BandSliders.svelte      the 10 up/down EQ sliders              (src/lib/equalizer/)
    EffectSliders.svelte    slider lists                           (src/lib/equalizer/)

  All the state and logic (opening, preview, export) is in
  src/lib/sfxEditor/sfxEditor.svelte.ts. Start reading there!

  Layout:
    ┌──────────────────────────────────────────────────────┐
    │ SFX Editor                            [Open a file…] │
    │ ┌ ▶ Preview  boom.wav  1.2 s → 3.4 s   [Export…] ┐   │
    │ │ ~~~~~~~ waveform (before + after) ~~~~~~~~~~~~ │   │
    │ └────────────────────────────────────────────────┘   │
    │ (No effect) (Big Hall) (Distortion) …                │
    │ ┌ Bass & treble ┐ ┌ Effects ───────────────────┐     │
    │ ┌ Shape ────────┐ │ distortion, reverb, echo … │     │
    └──────────────────────────────────────────────────────┘
-->
<script lang="ts">
  import { onMount } from "svelte";
  import { getCurrentWebview } from "@tauri-apps/api/webview";
  import { sfxEditor as editor } from "$lib/sfxEditor/sfxEditor.svelte";
  import { EDITOR_EFFECT_CONTROLS, EDITOR_FLAT, SHAPE_CONTROLS } from "$lib/sfxEditor/editorSettings";
  import PresetList from "$lib/presets/PresetList.svelte";
  import BandSliders from "$lib/equalizer/BandSliders.svelte";
  import EffectSliders from "$lib/equalizer/EffectSliders.svelte";
  import EditorWaveform from "./EditorWaveform.svelte";

  /** True while a file from File Explorer is being dragged over the window. */
  let draggingFile = $state(false);

  /** 1.234 → "1.2 s", 75 → "1:15" */
  function length(seconds: number): string {
    if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
    return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, "0")}`;
  }

  onMount(() => {
    editor.init(); // load the saved presets (only does anything the first time)

    // Files dragged in from File Explorer. Tauri catches them for us.
    let stop: (() => void) | null = null;
    let left = false; // set when you leave the page
    try {
      getCurrentWebview()
        .onDragDropEvent((event) => {
          const drop = event.payload;
          if (drop.type === "enter" || drop.type === "over") draggingFile = true;
          else if (drop.type === "leave") draggingFile = false;
          else if (drop.type === "drop") {
            draggingFile = false;
            if (drop.paths.length) editor.open(drop.paths[0]); // one sound at a time
          }
        })
        // If you already left the page before Tauri answered, stop at once
        // (otherwise this listener would be left running forever).
        .then((unlisten) => (left ? unlisten() : (stop = unlisten)))
        .catch(() => {});
    } catch {
      // Not inside the app (plain browser preview): nothing to listen to.
    }

    // Space bar = play / stop the preview (unless you're typing or on a slider).
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== " " || !editor.original) return;
      if ((e.target as HTMLElement).closest("input, textarea, button")) return;
      e.preventDefault();
      editor.togglePlay();
    };
    window.addEventListener("keydown", onKey);

    // Whatever onMount returns runs when you leave the page.
    return () => {
      left = true;
      stop?.();
      window.removeEventListener("keydown", onKey);
      editor.stop(); // don't keep previewing on another page
    };
  });
</script>

<div class="editor-page">
  <header class="top">
    <div>
      <h1 class="page-title">SFX Editor</h1>
      <p class="subtitle">Drop in a sound, pick a preset or move the sliders, then save it as a new file.</p>
    </div>
    <button onclick={() => editor.pickFile()} disabled={editor.loading}>Open a file…</button>
  </header>

  <!-- The sound card. It's also where you drop files (the whole window works, really). -->
  <section class="card ui-panel editor-card" class:drop-here={draggingFile}>
    {#if editor.original}
      <div class="card-top">
        <button class="play primary" onclick={() => editor.togglePlay()} aria-label={editor.playing ? "Stop" : "Preview"}>
          {editor.playing ? "■ Stop" : "▶ Preview"}
        </button>
        <label class="check" title="Keep repeating the preview">
          <input type="checkbox" bind:checked={editor.loop} /> Loop
        </label>

        <div class="info">
          <strong class="name" title={editor.path}>{editor.fileName}</strong>
          <span class="muted">
            {length(editor.original.duration)}
            {#if editor.edited && Math.abs(editor.edited.duration - editor.original.duration) > 0.05}
              → {length(editor.edited.duration)} with effects
            {/if}
            {#if editor.rendering}· applying effects…{/if}
          </span>
        </div>

        <!-- Everything about saving, kept together (moves to a 2nd line in a narrow window) -->
        <div class="save-group">
          <label class="check" title="Put the saved file in your Sound Effects library">
            <input type="checkbox" bind:checked={editor.addToLibrary} /> Add to Sound Effects
          </label>
          <!-- 16 or 24-bit: two small buttons that act as one switch -->
          <div class="bits ui-segments" role="radiogroup" aria-label="WAV quality">
            {#each [16, 24] as const as bits (bits)}
              <button
                class="flat"
                role="radio"
                aria-checked={editor.bitDepth === bits}
                class:on={editor.bitDepth === bits}
                onclick={() => editor.setBitDepth(bits)}
                title={bits === 16
                  ? "16-bit: smaller file, works in every program"
                  : "24-bit: finer detail for quiet sounds and fade-outs (file is 1.5× bigger)"}
              >
                {bits}-bit
              </button>
            {/each}
          </div>
          <button class="primary" onclick={() => editor.exportWav()} disabled={editor.exporting}>
            {editor.exporting ? "Saving…" : "Save as WAV…"}
          </button>
        </div>
        <button class="close" onclick={() => editor.close()} title="Close this sound (the file isn't changed)" aria-label="Close">×</button>
      </div>

      <div class="wave ui-screen">
        <EditorWaveform />
      </div>
    {:else}
      <div class="empty">
        {#if editor.loading}
          <p>Opening…</p>
        {:else}
          <h2>Drag a sound file here</h2>
          <p class="muted">
            Or <button class="link flat" onclick={() => editor.pickFile()}>choose one</button>, or right-click a sound on the
            Sound Effects page and pick "Edit in SFX Editor". Your original file is never changed: edits are saved as a new
            file.
          </p>
        {/if}
      </div>
    {/if}

    <!-- Always takes up its line, so nothing below jumps when a message appears. -->
    <p class="status" class:error={!!editor.error}>{editor.error ?? editor.message ?? ""}</p>
  </section>

  <PresetList bank={editor.presets} />

  <div class="panels">
    <div class="column">
      <section class="panel ui-panel">
        <h2>Bass &amp; treble</h2>
        <BandSliders bands={editor.settings.bands} onchange={(i, gain) => editor.setBand(i, gain)} />
      </section>
      <section class="panel ui-panel">
        <h2>Shape</h2>
        <EffectSliders
          controls={SHAPE_CONTROLS}
          settings={editor.settings}
          neutral={EDITOR_FLAT}
          onchange={(key, value) => editor.setKnob(key, value)}
        />
        <label class="check reverse" title="Play the sound backwards">
          <input type="checkbox" checked={editor.settings.reverse} onchange={(e) => editor.setReverse(e.currentTarget.checked)} />
          Reverse (play it backwards)
        </label>
      </section>
    </div>
    <section class="panel ui-panel">
      <h2>Effects</h2>
      <EffectSliders
        controls={EDITOR_EFFECT_CONTROLS}
        settings={editor.settings}
        neutral={EDITOR_FLAT}
        onchange={(key, value) => editor.setKnob(key, value)}
      />
    </section>
  </div>
</div>

<style>
  .editor-page {
    max-width: 1300px;
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding-bottom: 24px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 20px;
  }
  .subtitle {
    margin: 0;
    color: var(--color-text-muted);
  }
  .muted {
    color: var(--color-text-muted);
  }

  /* ---- The sound card ---- */
  .card {
    padding: 12px 14px 6px;
    background: var(--color-surface);
    border: 2px dashed var(--color-border);
    border-radius: var(--radius);
    transition: border-color 0.15s;
  }
  .card.drop-here {
    border-color: var(--color-accent);
  }
  .card-top {
    display: flex;
    flex-wrap: wrap; /* if there's no room, the save controls go on a second line */
    align-items: center;
    gap: 12px;
  }
  .save-group {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-left: auto; /* push to the right, also on the second line */
  }
  .play {
    min-width: 110px;
  }
  .info {
    flex: 1;
    min-width: 140px; /* room for the file name before things wrap */
    display: flex;
    flex-direction: column;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .info .muted {
    font-size: 0.85rem;
  }
  /* The 16/24-bit switch: two buttons joined into one pill. */
  .bits {
    display: flex;
    border: 1px solid var(--color-border);
    border-radius: 6px;
    overflow: hidden;
    flex-shrink: 0;
  }
  .bits button {
    border: none;
    border-radius: 0;
    background: transparent;
    color: var(--color-text-muted);
    padding: 6px 10px;
    font-size: 0.85rem;
    cursor: pointer;
  }
  .bits button.on {
    background: var(--color-accent);
    color: var(--color-on-accent);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    white-space: nowrap;
    cursor: pointer;
    font-size: 0.9rem;
  }
  .close {
    width: 32px;
    height: 32px;
    padding: 0;
    font-size: 1.2rem;
    line-height: 1;
  }
  .wave {
    height: 150px;
    margin-top: 10px;
  }

  .empty {
    height: 192px; /* about the same as a loaded card, so the page doesn't jump */
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    text-align: center;
  }
  .empty h2 {
    margin: 0 0 6px;
  }
  .empty p {
    max-width: 520px;
    margin: 0;
  }
  .link {
    background: none;
    border: none;
    padding: 0;
    color: var(--color-accent);
    text-decoration: underline;
    font: inherit;
  }

  .status {
    min-height: 1.4em;
    margin: 6px 0 0;
    font-size: 0.85rem;
    color: var(--color-accent);
  }
  .status.error {
    color: var(--color-text);
    font-weight: 600;
  }

  /* ---- Slider panels ---- */
  .panels {
    display: grid;
    grid-template-columns: minmax(420px, 1fr) minmax(300px, 1fr);
    align-items: start;
    gap: 20px;
  }
  .column {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }
  .panel {
    padding: 16px 20px 20px;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  h2 {
    margin: 0 0 12px;
    font-size: 1.05rem;
    font-weight: 600;
  }
  .reverse {
    margin-top: 14px;
  }

  /* Narrow window: stack the panels. */
  @media (max-width: 1150px) {
    .panels {
      grid-template-columns: 1fr;
    }
  }
</style>
