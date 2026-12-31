<script lang="ts" module>
  /** How a button looks. Without a look of its own, it is as on the controller. */
  export type Look = "" | "other" | "unsaved" | "tested" | "down" | "down shaking" | "waiting";
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Button } from "../core/config";
  import { BUTTONS } from "../core/format";
  import type { Sticks } from "../core/live";
  import { isPhone } from "../state/window.svelte";
  import { t } from "../texts/texts.svelte";
  import {
    BEHIND_THE_BODY, BODY, LABELS, LIGHTS, PROFILE_BUTTON, SHARE_BUTTON, STICK_RADIUS, STICKS,
  } from "./geometry";
  import { curve, middleOf, shapeOf, sign, star } from "./shapes";

  interface Props {
    /** Which of the lights is on. */
    light?: number | null;
    look?: (button: Button) => Look;
    /** What a button says to somebody who does not see it. Without this, the buttons are only a picture. */
    label?: (button: Button) => string;
    selected?: Button | null;
    onselect?: (button: Button) => void;
    /** Somebody presses a button of the drawing and lets go of it, only in the example. */
    onhold?: (button: Button, event?: PointerEvent) => void;
    onrelease?: (button: Button) => void;
    /** The small button below the lights. */
    onswitch?: (() => void) | undefined;
    /** Whether the user should press that button now. */
    hint?: boolean;
    /** How far the sticks are moved. */
    sticks?: Sticks;
    isFaded?: boolean;
    /** What comes behind and in front of the buttons. */
    behind?: Snippet;
    inFront?: Snippet;
  }

  const {
    light = null, look = () => "", label, selected = null, onselect, onhold, onrelease, onswitch, hint = false,
    sticks = { L3: [0, 0], R3: [0, 0] }, isFaded = false, behind, inFront,
  }: Props = $props();

  // The same on every page, so that the drawing stays where it is. Below it is the room for what P1 and P2 send; on a
  // phone, that is said elsewhere. The cable and other lines may go beyond it.
  const viewBox = $derived(isPhone.current ? "-6 -4 452 336" : "-6 -4 452 356");

  const STICK_WAY = 8;               // how far a stick moves in the drawing
  const isBehind = (button: Button) => BEHIND_THE_BODY.some((name) => name === button);
  const isLabelled = (button: Button) => LABELS.some((name) => name === button);
  const [front, back] = [BUTTONS.filter((name) => !isBehind(name)), BUTTONS.filter(isBehind)];

  function shiftOf(button: Button): string | undefined {
    if (button !== "L3" && button !== "R3") return undefined;
    const [x, y] = sticks[button];
    return x || y ? `translate(${STICK_WAY * x} ${-STICK_WAY * y})` : undefined;
  }

  function isTrigger(event: KeyboardEvent): boolean {
    if (event.key !== "Enter" && event.key !== " ") return false;
    event.preventDefault();
    return !event.repeat;
  }

  function pressKey(event: KeyboardEvent, button: Button): void {
    if (!isTrigger(event)) return;
    onselect?.(button);
    onhold?.(button);
  }
</script>

{#snippet outline(button: Button, name: string, margin = 0)}
  {const shape = $derived(shapeOf(button))}
  {#if shape.kind === "circle"}
    <circle class={name} cx={shape.center[0]} cy={shape.center[1]} r={shape.radius + margin} />
  {:else if shape.kind === "box"}
    {const width = $derived(shape.to[0] - shape.from[0] + 2 * margin)}
    {const height = $derived(shape.to[1] - shape.from[1] + 2 * margin)}
    <rect
      class={name} x={shape.from[0] - margin} y={shape.from[1] - margin} {width} {height} rx={height / 2} />
  {:else if shape.kind === "smooth"}
    <path class={name} d={curve(shape.points)} />
  {:else}
    <polygon class={name} points={shape.points.join(" ")} />
  {/if}
{/snippet}

{#snippet part(button: Button)}
  {const [x, y] = $derived(middleOf(button))}
  {@render outline(button, "pad")}
  {#if isLabelled(button)}
    <text {x} {y}>{button}</text>
  {:else if button === "Star"}
    <polygon class="star" points={star([x, y])} />
  {:else if button === "Menu" || button === "View"}
    <path class="sign" d={sign(button, [x, y])} />
  {/if}
{/snippet}

{#snippet parts(buttons: readonly Button[])}
  {#each buttons as button (button)}
    {#if label}
      <g
        class={["part", look(button)]} data-button={button} transform={shiftOf(button)}
        role="button" tabindex="0" aria-label={label(button)} aria-pressed={onselect ? selected === button : undefined}
        onclick={() => onselect?.(button)} onpointerdown={(event) => onhold?.(button, event)}
        onkeydown={(event) => pressKey(event, button)} onkeyup={() => onrelease?.(button)}
        onblur={() => onrelease?.(button)}>
        {@render part(button)}
      </g>
    {:else}
      <g class={["part", look(button)]} data-button={button} transform={shiftOf(button)}>{@render part(button)}</g>
    {/if}
  {/each}
{/snippet}

{#snippet pill([left, top, right, bottom]: readonly [number, number, number, number], name: string)}
  <rect class={name} x={left} y={top} width={right - left} height={bottom - top} rx="6" />
{/snippet}

<svg
  class={["drawing", isFaded && "faded", label && "usable", onhold && "playable"]} {viewBox} role="group"
  aria-label={t("drawing.title")}>
  {@render behind?.()}
  {@render parts(back)}
  <path class="body" d={curve(BODY)} />
  {#each STICKS as stick (stick)}
    {const [x, y] = $derived(middleOf(stick))}
    <circle class="well" cx={x} cy={y} r={STICK_RADIUS} />
  {/each}
  {@render pill(SHARE_BUTTON, "plain")}
  {#if onswitch}
    <g
      class="part switch" role="button" tabindex="0" aria-label={t("drawing.switch")} onclick={onswitch}
      onkeydown={(event) => { if (isTrigger(event)) onswitch(); }}>
      {@render pill(PROFILE_BUTTON, hint ? "plain hint" : "plain usable-pill")}
    </g>
  {:else}
    {@render pill(PROFILE_BUTTON, hint ? "plain hint" : "plain")}
  {/if}
  {#each LIGHTS as [x, y], index (index)}
    <circle class={["light", index + 1 === light && "on"]} cx={x} cy={y} r={index + 1 === light ? 4.4 : 2.6} />
  {/each}
  {@render inFront?.()}
  {@render parts(front)}
  {#if selected}<g class="ring" transform={shiftOf(selected)}>{@render outline(selected, "", 4)}</g>{/if}
</svg>

<style>
  .drawing {
    display: block;
    width: 100%;
    height: 100%;
    min-height: 0;
    max-width: clamp(724px, 42vw, 1000px);
    margin: 0 auto;
    overflow: visible;
  }
  .faded { opacity: 0.4; }
  svg :global(text) {
    font: 700 10px var(--head);
    text-anchor: middle;
    dominant-baseline: central;
    fill: var(--ink);
    pointer-events: none;
  }
  /* what is pressed changes at once, and fades when it is let go */
  .pad {
    fill: var(--desk);
    stroke: var(--ink);
    stroke-width: 1.1;
    stroke-linejoin: round;
    transition: fill 120ms ease, stroke 120ms ease;
  }
  .down .pad { transition: none; }
  .part { outline: none; }
  .usable .part { cursor: pointer; }
  .playable .part { touch-action: none; }
  .part:focus-visible .pad { stroke: var(--select); stroke-width: 4; }
  .sign { fill: none; stroke: var(--ink); stroke-width: 1.3; }
  .star { fill: var(--ink); }

  .other {
    .pad { fill: var(--ink); }
    text, .star { fill: var(--desk); }
    .sign { stroke: var(--desk); }
  }
  .unsaved {
    .pad { fill: var(--unsaved); stroke: var(--unsaved); }
    text, .star { fill: var(--on-unsaved); }
    .sign { stroke: var(--on-unsaved); }
  }
  .tested .pad { fill: var(--sunk); stroke: var(--live); stroke-width: 2.2; }
  .down {
    .pad { fill: var(--live); stroke: var(--live); }
    text, .star { fill: var(--desk); }
    .sign { stroke: var(--desk); }
  }
  .waiting .pad { animation: waiting 1.8s ease-in-out infinite; }
  .shaking { animation: shaking 0.08s linear infinite alternate; }

  .body { fill: var(--shell); stroke: var(--ink); stroke-width: 1.6; }
  .well { fill: var(--sunk); }
  .plain { fill: var(--shell); stroke: var(--control); stroke-width: 1.4; }
  .switch { cursor: pointer; }
  .usable-pill { stroke: var(--ink); }
  .switch:focus-visible .plain { stroke: var(--select); stroke-width: 4; }
  .hint { stroke: var(--live); stroke-width: 3; }
  .light { fill: var(--control); }
  .light.on { fill: var(--ink); }
  .ring {
    fill: none;
    stroke: var(--select);
    stroke-width: 3;
    stroke-linejoin: round;
    pointer-events: none;
  }

  @media (hover: hover) and (pointer: fine) {
    .usable .part:hover .pad { stroke-width: 2.4; }
    .switch:hover .plain:not(.hint) { stroke: var(--select); }
  }
  /* so small, only larger letters and thicker lines can be seen */
  @media (width < 720px) {
    svg :global(text) { font-size: 12.5px; }
    [data-button="Xbox"] :global(text) { display: none; }
    .pad { stroke-width: 1.6; }
    .tested .pad { stroke-width: 3; }
    .body { stroke-width: 2.4; }
  }

  @keyframes waiting { 50% { stroke: var(--select); stroke-width: 5; } }
  @keyframes shaking { from { translate: -0.8px 0; } to { translate: 0.8px 0; } }
</style>
