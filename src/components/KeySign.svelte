<script lang="ts" module>
  /** How far the arrow that points to the right has to be turned. Fonts have arrows of very different sizes. */
  const TURNS: Readonly<Record<string, number>> = { Right: 0, Down: 90, Left: 180, Up: 270 };
</script>

<script lang="ts">
  import { term } from "../texts/texts.svelte";
  import { sign } from "../drawing/shapes";

  /** What is on a key: its letters, or the sign that the controller has there. */
  const { name }: { name: string } = $props();
</script>

{#if name === "View" || name === "Menu"}
  <svg viewBox="-9 -9 18 18" role="img" aria-label={term("key", name)}><path d={sign(name, [0, 0])} /></svg>
{:else if name in TURNS}
  <svg viewBox="-9 -9 18 18" role="img" aria-label={term("key", name)}>
    <path d="M-3.7 0H3.7M0.3 -3.4L3.7 0L0.3 3.4" transform="rotate({TURNS[name]})" />
  </svg>
{:else}
  {term("key", name)}
{/if}

<style>
  svg {
    display: block;
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.3;
  }
</style>
