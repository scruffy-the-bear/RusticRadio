<!--
  BandSliders.svelte — the 10 classic up/down EQ sliders.

  Left = deep bass (32 Hz), right = sparkly treble (16 kHz).
  Up = louder, down = quieter, middle = unchanged.
  Double-click a slider to put it back in the middle.

  Used by the Equalizer and the SFX Editor. Each passes in the current
  band values and a function to call when one is moved.
-->
<script lang="ts">
  import { BANDS, BAND_RANGE } from "./eqSettings";

  let { bands, onchange }: { bands: number[]; onchange: (index: number, gain: number) => void } = $props();

  /** 1000 → "1k", 125 → "125" */
  const label = (hz: number) => (hz >= 1000 ? `${hz / 1000}k` : `${hz}`);
  /** 3 → "+3", -4.5 → "−4.5", 0 → "0" */
  const db = (v: number) => (v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0");
  /** Friendly names under a few of the bands, so the scale makes sense. */
  const zone: Record<number, string> = { 64: "Bass", 1000: "Mids", 8000: "Treble" };
</script>

<div class="bands ui-bands">
  <!-- The dB scale on the left -->
  <div class="scale" aria-hidden="true">
    <span>+{BAND_RANGE}</span><span>0</span><span>−{BAND_RANGE}</span>
  </div>

  {#each BANDS as hz, i (hz)}
    {@const value = bands[i] ?? 0}
    <div class="band">
      <span class="value" class:changed={value !== 0}>{db(value)}</span>
      <input
        type="range"
        min={-BAND_RANGE}
        max={BAND_RANGE}
        step="0.5"
        {value}
        style:--fill="{((value + BAND_RANGE) / (BAND_RANGE * 2)) * 100}%"
        oninput={(e) => onchange(i, Number(e.currentTarget.value))}
        ondblclick={() => onchange(i, 0)}
        aria-label="{label(hz)} hertz"
        title="Double-click to reset"
      />
      <span class="hz">{label(hz)}</span>
      <span class="zone">{zone[hz] ?? ""}</span>
    </div>
  {/each}
</div>

<style>
  .bands {
    display: flex;
    justify-content: space-between;
    gap: 4px;
  }
  .scale {
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    /* lines up with the top and bottom of the sliders */
    padding: 26px 0 44px;
    font-size: 0.72rem;
    color: var(--color-text-muted);
    text-align: right;
  }
  .band {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    flex: 1;
    min-width: 0;
  }
  .value {
    min-height: 1.3em;
    font-size: 0.8rem;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .value.changed {
    color: var(--color-accent);
    font-weight: 600;
  }
  /* A vertical slider: the page is written top-to-bottom for this one element,
     and "rtl" flips it so up = more. */
  input[type="range"] {
    writing-mode: vertical-lr;
    direction: rtl;
    width: 28px;
    height: 190px;
  }
  .hz {
    font-size: 0.8rem;
    font-weight: 600;
  }
  .zone {
    min-height: 1.2em;
    font-size: 0.7rem;
    color: var(--color-text-muted);
  }
</style>
