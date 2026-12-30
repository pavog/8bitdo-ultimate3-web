<script lang="ts">
  import KeySign from "../../components/KeySign.svelte";
  import Title from "../../components/Title.svelte";
  import Workspace from "../../components/Workspace.svelte";
  import type { Direction } from "../../core/live";
  import { percent } from "../../core/live";
  import LiveDrawing from "../../drawing/LiveDrawing.svelte";
  import type { Session } from "../../state/session.svelte";
  import { REPORTED_BUTTONS } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { listing, t, term } from "../../texts/texts.svelte";
  import { titleOf } from "../../texts/titles";

  const { session }: { session: Session } = $props();

  /** What is together on the controller is together here. */
  const FIELDS = [
    "LT", "LB", "RB", "RT", "L3", "R3", "View", "Menu", "Up", "Down", "Left", "Right", "A", "B", "X", "Y",
  ] as const satisfies typeof REPORTED_BUTTONS;

  const arriving = $derived([...session.arriving]);
  const sources = $derived(arriving.length === 1 ? session.sourcesOf(arriving[0] ?? "") : []);
  const active = $derived(session.original?.profiles.find(({ number }) => number === session.activeProfile));
  const isComplete = $derived(session.tested.size === REPORTED_BUTTONS.length);
  const axes = $derived([
    { name: t("home.left_stick"), at: session.sticks.L3 },
    { name: t("home.right_stick"), at: session.sticks.R3 },
  ]);
  const triggers = $derived([
    { name: "LT", depth: percent(session.input?.leftTrigger ?? 0) },
    { name: "RT", depth: percent(session.input?.rightTrigger ?? 0) },
  ]);
  const about = $derived.by(() => {
    if (session.changeCount) return t("home.unsaved");
    if (!active) return t("home.meaning_unknown");
    return t("home.meaning", { number: active.number, name: titleOf(active) });
  });

  function look(button: string): string {
    if (session.arriving.has(button)) return "down";
    return session.tested.has(button) ? "tested" : "";
  }

  const hundredths = ([x, y]: Direction) => `${Math.round(x * 100)} / ${Math.round(y * 100)}`;
</script>

{#snippet head()}
  <Title title={t("home.title")} {about} isWarning={session.changeCount > 0} />
{/snippet}

{#snippet drawing()}
  <LiveDrawing {session} {look} />
{/snippet}

{#snippet live()}
  {#if isPhone.current && session.changeCount}<p class="unsaved-text little">{about}</p>{/if}
  <div class="status">
    <div class={["arrives", !arriving.length && "nothing"]} role="status">
      {#if arriving.length}
        <b>{listing(arriving.map((key) => term("key", key)))}</b>
        <small>
          {#if sources.length > 1}
            {t("home.source", { buttons: listing(sources.map((name) => term("key", name)), "or") })}
          {:else}
            {t("home.arrives")}
          {/if}
        </small>
      {:else}
        {session.isExample ? t("home.press_example") : t("home.press")}
      {/if}
    </div>
    {#if isPhone.current && active}
      <p class="muted little">{t("home.active", { number: active.number, name: titleOf(active) })}</p>
    {/if}
  </div>
  <hr>
  <div class="axes">
    {#each axes as { name, at } (name)}
      <figure>
        <svg viewBox="-32 -32 64 64" aria-hidden="true">
          <circle r="31" /><path d="M-31 0h62M0 -31v62" /><circle class="at" cx={at[0] * 23} cy={at[1] * -23} r="6.400" />
        </svg>
        <figcaption><span class="muted little">{name}</span><b>{hundredths(at)}</b></figcaption>
      </figure>
    {/each}
  </div>
  <div class="triggers">
    {#each triggers as { name, depth } (name)}
      <div class="trigger">
        <b>{name}</b>
        <div class="depth"><i style:width="{depth}%"></i></div>
        <span>{t("percent", { percent: depth })}</span>
      </div>
    {/each}
  </div>
{/snippet}

{#snippet tested()}
  <hr class="between">
  <div class="group">
    <div class="counted">
      <p class={{ complete: isComplete }}>
        {t("home.count", { count: session.tested.size, total: REPORTED_BUTTONS.length })}
      </p>
      <button class="quiet" disabled={!session.tested.size} onclick={() => (session.tested = new Set())}>
        {t("home.count_again")}
      </button>
    </div>
    <ul>
      {#each FIELDS as name (name)}
        <li class={look(name)} data-field={name} title={term("key", name)}>
          <KeySign {name} />
          {#if session.tested.has(name)}<span class="unseen">{t("home.tested")}</span>{/if}
        </li>
      {/each}
    </ul>
  </div>
  <p class="muted little">{t("home.not_reported")}</p>
{/snippet}

<Workspace {session} {head} {drawing} first={live} second={tested} />

<style>
  .status { display: flex; justify-content: space-between; align-items: center; gap: 16px; }
  .status > p { flex: none; }
  /* so that nothing below moves when something arrives */
  .arrives { min-height: 80px; min-width: 0; }
  .arrives b {
    display: block;
    font-family: var(--head);
    font-size: 36px;
    line-height: 1.2;
    color: var(--live);
  }
  .arrives small { font-size: 15px; color: var(--muted); }
  .nothing {
    font-family: var(--head);
    font-weight: 700;
    font-size: 22px;
    line-height: 1.2;
    color: var(--muted);
    text-wrap: balance;
  }
  .axes { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  figure { margin: 0; display: flex; align-items: center; gap: 12px; }
  figure svg { width: 64px; height: 64px; flex: none; }
  figcaption { display: grid; line-height: 20px; }
  figure circle { fill: var(--desk); stroke: var(--control); stroke-width: 1.5; }
  figure .at { fill: var(--live); stroke: none; }
  figure path { stroke: var(--line); }
  .triggers { display: grid; gap: 12px; }
  .trigger { display: grid; grid-template-columns: 22px 1fr 44px; gap: 12px; align-items: center; }
  .trigger span { text-align: right; }
  .depth { height: 8px; border-radius: 4px; background: var(--sunk); overflow: hidden; }
  .depth i { display: block; height: 100%; background: var(--live); }

  .counted { display: flex; justify-content: space-between; align-items: center; gap: 8px; font-weight: 700; }
  .counted .quiet { margin-right: -8px; }
  .complete { color: var(--live); }
  ul { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  li {
    height: 32px;
    display: grid;
    place-content: center;
    border: 1px solid var(--control);
    border-radius: var(--round);
    color: var(--muted);
    font-size: 13px;
    font-weight: 700;
    position: relative;
    transition: background-color 120ms ease, border-color 120ms ease;
  }
  li.tested { background: var(--sunk); border: 2px solid var(--live); color: var(--ink); }
  li.down { background: var(--live); border-color: var(--live); color: var(--desk); transition: none; }

  @media (720px <= width < 996px) {
    li { height: 40px; }
  }
  @media (width < 720px) {
    .arrives { min-height: 54px; }
    .arrives b { font-size: 28px; }
    .arrives small { font-size: 13px; }
    .nothing { font-size: 15px; line-height: 1.4; }
    figure svg { width: 56px; height: 56px; }
    .triggers { grid-template-columns: 1fr 1fr; gap: 16px; }
    .trigger { gap: 8px; }
    ul { grid-template-columns: repeat(8, minmax(0, 1fr)); }
  }
</style>
