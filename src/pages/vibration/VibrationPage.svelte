<script lang="ts">
  import { onDestroy } from "svelte";
  import Choice from "../../components/Choice.svelte";
  import Title from "../../components/Title.svelte";
  import Workspace from "../../components/Workspace.svelte";
  import type { Button } from "../../core/config";
  import type { Vibration } from "../../core/vibration";
  import type { FOLLOWING } from "../../core/vibration";
  import { isSingle, PATTERNS, SINGLE } from "../../core/vibration";
  import type { Look } from "../../drawing/Drawing.svelte";
  import LiveDrawing from "../../drawing/LiveDrawing.svelte";
  import type { Session } from "../../state/session.svelte";
  import type { VibrationTest } from "../../state/vibration.svelte";
  import { STRENGTHS } from "../../state/vibration.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { sentence, t, term } from "../../texts/texts.svelte";

  const { session, vibration }: { session: Session; vibration: VibrationTest } = $props();

  /** The last one has a whole row, which the longest name needs. */
  const FOLLOWING_NAMES = ["drive", "shoot", "follow"] as const satisfies readonly (keyof typeof FOLLOWING)[];

  const namesOf = <Name extends Vibration>(patterns: Record<Name, unknown>) => Object.keys(patterns) as Name[];
  const strengths = $derived(STRENGTHS.map((value) => ({ value, text: t("percent", { percent: value }) })));
  const canPlay = $derived(session.link === "open");
  const about = $derived(session.isExample ? t("vibration.meaning_example") : t("vibration.meaning"));
  const grips = $derived([
    { name: "left", x: 48, strength: vibration.strengths.leftGrip },
    { name: "right", x: 392, strength: vibration.strengths.rightGrip },
  ]);
  const explanation = $derived.by(() => {
    const { playing } = vibration;
    // a phone has no title that would say what the example can do
    if (!playing) return isPhone.current && session.isExample ? about : t("vibration.choose");
    if (isSingle(playing)) return t("vibration.one_motor");
    return t(`vibration.${playing}_hint`);
  });

  const titleOf = (name: Vibration) => (isSingle(name) ? sentence(term("motor", name)) : t(`vibration.${name}`));

  function look(button: Button): Look {
    if (button === "LT" && vibration.strengths.leftTrigger) return "down shaking";
    if (button === "RT" && vibration.strengths.rightTrigger) return "down shaking";
    return "";
  }

  // the motors must not go on while nobody looks at the page that can stop them
  onDestroy(() => vibration.stop());
</script>

<svelte:document onvisibilitychange={() => { if (document.hidden) vibration.stop(); }} />

{#snippet head()}
  <Title title={t("vibration.title")} {about} />
{/snippet}

{#snippet motors()}
  {#each grips as { name, x, strength } (name)}
    <circle class="motor" cx={x} cy="268" r="20" />
    <circle class="motor running" cx={x} cy="268" r="20" opacity={strength / 100} />
  {/each}
{/snippet}

{#snippet drawing()}
  <LiveDrawing {session} {look} inFront={motors} />
{/snippet}

{#snippet group(title: string, names: readonly Vibration[])}
  <div class="group" role="group" aria-label={title}>
    <span class="muted little">{title}</span>
    <div class="patterns">
      {#each names as name (name)}
        <button
          class="press" aria-pressed={vibration.playing === name} disabled={!canPlay} data-vibration={name}
          onclick={() => vibration.toggle(name)}>
          {titleOf(name)}
        </button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet running()}
  <div class="status">
    <div class="head">
      <div>
        <h2 class={{ running: vibration.playing }}>
          {vibration.playing ? titleOf(vibration.playing) : t("vibration.nothing")}
        </h2>
        <p class="explanation" role="status">{explanation}</p>
      </div>
      <!-- always there, so that a hand finds it without looking -->
      <button class="button" disabled={!vibration.playing} onclick={() => vibration.stop()}>{t("vibration.stop")}</button>
    </div>
  </div>
  <hr class="below-status">
  <div class="group">
    <span class="muted little">{t("vibration.strength")}</span>
    <Choice
      name={t("vibration.strength")} options={strengths} value={vibration.strength}
      onchoose={(value) => vibration.setStrength(value)} />
  </div>
  {@render group(t("vibration.single"), namesOf(SINGLE))}
{/snippet}

{#snippet patterns()}
  {@render group(t("vibration.patterns"), namesOf(PATTERNS))}
  {@render group(t("vibration.following"), FOLLOWING_NAMES)}
{/snippet}

<Workspace {session} {head} {drawing} first={running} second={patterns} isPinned />

<style>
  .motor { fill: var(--sunk); stroke: var(--control); stroke-width: 1.4; }
  .motor.running { fill: var(--live); stroke: var(--live); transition: opacity 0.1s; }
  h2.running { color: var(--live); }
  /* so that the buttons below stay where they are, however long the explanation is */
  .explanation { min-height: 4.5em; margin-top: 4px; color: var(--muted); text-wrap: pretty; }
  .patterns { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }
  .patterns button {
    min-height: 44px;
    border: 1px solid var(--control);
    background: var(--desk);
    border-radius: var(--round);
    padding: 4px 12px;
    font-weight: 500;
    line-height: 1.2;
    text-align: left;
  }
  .patterns button:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .patterns button:disabled { border-color: var(--line); color: var(--muted); }
  .patterns button[aria-pressed="true"] {
    background: var(--live);
    border-color: var(--live);
    color: var(--desk);
    font-weight: 700;
  }
  @media (hover: hover) and (pointer: fine) {
    .patterns button:not([aria-pressed="true"]):hover:enabled {
      border-color: var(--ink);
      box-shadow: inset 0 0 0 1px var(--ink);
    }
  }
  /* on a phone, what is running stays in view with the button that stops it, below the drawing if that stays, too */
  @media (width < 720px) {
    .below-status { display: none; }
    .group :global(button) { scroll-margin-top: 130px; }
    .status {
      position: sticky;
      top: var(--topbar-height);
      z-index: 1;
      margin: -16px -16px 0;
      padding: 12px 16px;
      background: var(--shell);
      border-bottom: 1px solid var(--line);
    }
    .explanation { min-height: 3em; font-size: 13px; }
  }
  @media (width < 720px) and (height >= 700px) {
    .status { top: calc(var(--topbar-height) + var(--sheet-height)); }
    .group :global(button) { scroll-margin-top: calc(var(--sheet-height) + 130px); }
  }
</style>
