<!--
  Equalizer page — changes how whatever is playing sounds: music or radio.

  This file only arranges the pieces:
    Waveform.svelte       the live sound-wave picture (this folder)
  Shared with the SFX Editor:
    PresetList.svelte     preset buttons + Save / Update / Undo  (src/lib/presets/)
    BandSliders.svelte    the 10 up/down EQ sliders              (src/lib/equalizer/)
    EffectSliders.svelte  distortion, bit crush, reverb …        (src/lib/equalizer/)

  The state (presets, knobs, saving) lives in src/lib/equalizer/equalizer.svelte.ts,
  and the actual sound processing in src/lib/equalizer/audioEngine.ts.

  Layout:
    ┌──────────────────────────────────────────────┐
    │ Equalizer                          [ On/Off ] │
    │ ┌ waveform ───────────────────────────────┐   │
    │ └──────────────────────────────────────────┘  │
    │ (Default) (Bass Boost) (Lofi) …               │
    │ ┌ Bands ────────────┐ ┌ Effects ──────────┐   │
    └──────────────────────────────────────────────┘
-->
<script lang="ts">
  import { equalizer } from "$lib/equalizer/equalizer.svelte";
  import { player } from "$lib/player/player.svelte";
  import { EFFECT_CONTROLS, FLAT } from "$lib/equalizer/eqSettings";
  import Waveform from "./Waveform.svelte";
  import PresetList from "$lib/presets/PresetList.svelte";
  import BandSliders from "$lib/equalizer/BandSliders.svelte";
  import EffectSliders from "$lib/equalizer/EffectSliders.svelte";
</script>

<div class="eq-page">
  <header class="top">
    <div>
      <h1 class="page-title">Equalizer</h1>
      <p class="subtitle">Shape the sound of your music and radio. Pick a preset, or move the sliders.</p>
    </div>
    <!-- A big on/off switch. It's a checkbox underneath, styled to look like a switch. -->
    <label class="switch" title="Turn all effects on or off">
      <input type="checkbox" checked={equalizer.enabled} onchange={(e) => equalizer.setEnabled(e.currentTarget.checked)} />
      <span class="track ui-switch"><span class="knob"></span></span>
      <span class="switch-label">{equalizer.enabled ? "On" : "Off"}</span>
    </label>
  </header>

  <section class="visual ui-panel ui-screen">
    <Waveform />
    <div class="caption">
      {#if !player.current}
        Play some music or a radio station to see it here.
      {:else if player.current.noEffects}
        Sound effects always play exactly as they are, so the Equalizer doesn't change them.
      {:else if !player.effectsActive}
        This station doesn't allow sound effects, so the Equalizer can't change it. Your music and iHeartRadio stations work.
      {:else}
        <strong>{player.current.title}</strong>{player.current.subtitle ? ` · ${player.current.subtitle}` : ""}
      {/if}
    </div>
  </section>

  <PresetList bank={equalizer.presets} />

  <div class="panels" class:off={!equalizer.enabled}>
    <section class="panel ui-panel">
      <h2>Bass &amp; treble</h2>
      <BandSliders bands={equalizer.settings.bands} onchange={(i, gain) => equalizer.setBand(i, gain)} />
    </section>
    <section class="panel ui-panel">
      <h2>Effects</h2>
      <EffectSliders
        controls={EFFECT_CONTROLS}
        settings={equalizer.settings}
        neutral={FLAT}
        onchange={(key, value) => equalizer.setEffect(key, value)}
      />
    </section>
  </div>
</div>

<style>
  .eq-page {
    max-width: 1300px;
  }
  .top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 20px;
  }
  .subtitle {
    margin: 0 0 18px;
    color: var(--color-text-muted);
  }

  /* ---- On/Off switch ---- */
  .switch {
    display: flex;
    align-items: center;
    gap: 10px;
    cursor: pointer;
    user-select: none;
  }
  .switch input {
    /* hidden, but still works with the keyboard and screen readers */
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }
  .track {
    position: relative;
    width: 52px;
    height: 28px;
    border-radius: 999px;
    background: var(--color-surface-hover);
    border: 1px solid var(--color-border);
    transition: background 0.15s;
  }
  .knob {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 20px;
    height: 20px;
    border-radius: 50%;
    background: var(--color-text-muted);
    transition: transform 0.15s, background 0.15s;
  }
  .switch input:checked + .track {
    background: var(--color-accent);
    border-color: var(--color-accent);
  }
  .switch input:checked + .track .knob {
    transform: translateX(24px);
    background: var(--color-on-accent);
  }
  .switch input:focus-visible + .track {
    outline: 2px solid var(--color-accent);
    outline-offset: 2px;
  }
  .switch-label {
    min-width: 2em;
    font-weight: 600;
  }

  /* ---- Waveform card ---- */
  .visual {
    position: relative;
    height: 170px;
    margin-bottom: 20px;
    overflow: hidden;
    background: var(--color-surface);
    border: 1px solid var(--color-border);
    border-radius: var(--radius);
  }
  .caption {
    position: absolute;
    left: 14px;
    right: 14px;
    bottom: 10px;
    font-size: 0.85rem;
    color: var(--color-text-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .caption strong {
    color: var(--color-text);
  }

  /* ---- Slider panels ---- */
  .panels {
    display: grid;
    grid-template-columns: minmax(420px, 1fr) minmax(300px, 1fr);
    align-items: start; /* each panel only as tall as its contents */
    gap: 20px;
    margin-top: 16px;
    transition: opacity 0.15s;
  }
  .panels.off {
    opacity: 0.5; /* still usable: touching a slider switches the EQ back on */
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

  /* Narrow window: stack the two panels. */
  @media (max-width: 1150px) {
    .panels {
      grid-template-columns: 1fr;
    }
  }
</style>
