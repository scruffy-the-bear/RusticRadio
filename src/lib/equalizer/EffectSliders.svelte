<!--
  EffectSliders.svelte — the sound-effect sliders (distortion, reverb, crackle …).

  Which sliders to draw comes from a list (`controls`), e.g. EFFECT_CONTROLS
  in eqSettings.ts, so adding a new effect to that list makes it show up
  here automatically. Double-click a slider to put it back to neutral.

  Used by the Equalizer and the SFX Editor. Props:
    controls  the sliders to draw
    settings  where the current values are read from
    neutral   the "off" value of each knob (for double-click + highlighting)
    onchange  called with (knob name, new value) when a slider moves

  `generics="K"` = the knob names, so TypeScript checks they all match.
-->
<script lang="ts" generics="K extends string">
  import type { EffectControl } from "./eqSettings";

  let {
    controls,
    settings,
    neutral,
    onchange,
  }: {
    controls: EffectControl<K>[];
    settings: Record<K, number>;
    neutral: Record<K, number>;
    onchange: (key: K, value: number) => void;
  } = $props();

  // The slider itself always goes 0 … 1000. For most controls that maps
  // straight onto min … max. For the "log" ones (frequencies) it maps onto
  // octaves instead: 20→40 Hz gets as much room as 5000→10000 Hz, which
  // matches how we hear pitch.
  const STEPS = 1000;

  function toSlider(c: EffectControl<K>, value: number): number {
    if (c.scale === "log") return (Math.log(value / c.min) / Math.log(c.max / c.min)) * STEPS;
    return ((value - c.min) / (c.max - c.min)) * STEPS;
  }

  function fromSlider(c: EffectControl<K>, position: number): number {
    const t = position / STEPS;
    const raw = c.scale === "log" ? c.min * Math.pow(c.max / c.min, t) : c.min + t * (c.max - c.min);
    // Snap to the control's step, e.g. whole percents or half dBs.
    return Math.round(raw / c.step) * c.step;
  }
</script>

<div class="effects">
  {#each controls as c (c.key)}
    {@const value = settings[c.key]}
    {@const off = value === neutral[c.key]}
    <label class="effect" title={c.hint}>
      <span class="top">
        <span class="name">{c.label}</span>
        <span class="value" class:on={!off}>{c.format(value)}</span>
      </span>
      <input
        type="range"
        min="0"
        max={STEPS}
        step="1"
        value={toSlider(c, value)}
        style:--fill="{(toSlider(c, value) / STEPS) * 100}%"
        oninput={(e) => onchange(c.key, fromSlider(c, Number(e.currentTarget.value)))}
        ondblclick={() => onchange(c.key, neutral[c.key])}
      />
      <span class="hint">{c.hint}</span>
    </label>
  {/each}
</div>

<style>
  .effects {
    display: grid;
    /* as many 220px-wide columns as fit */
    grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
    gap: 14px 24px;
  }
  .effect {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .top {
    display: flex;
    justify-content: space-between;
  }
  .name {
    font-weight: 600;
  }
  .value {
    font-size: 0.85rem;
    font-variant-numeric: tabular-nums;
    color: var(--color-text-muted);
  }
  .value.on {
    color: var(--color-accent);
    font-weight: 600;
  }
  input[type="range"] {
    width: 100%;
  }
  .hint {
    font-size: 0.75rem;
    color: var(--color-text-muted);
  }
</style>
