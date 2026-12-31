<script lang="ts">
  import Icon from "../../components/Icon.svelte";
  import Workspace from "../../components/Workspace.svelte";
  import type { Button, Range } from "../../core/config";
  import { isEmpty, strengthRange } from "../../core/config";
  import { BUTTONS, MOTORS, NAME_LENGTH, SWAPPING_BUTTONS, USUAL_MAPPING } from "../../core/format";
  import { calloutsFor, needsRoomBeside } from "../../drawing/callouts";
  import Drawing from "../../drawing/Drawing.svelte";
  import type { Session } from "../../state/session.svelte";
  import { sentBy } from "../../state/session.svelte";
  import { hasRoomBeside, isPhone, isStacked } from "../../state/window.svelte";
  import { listing, sentence, t, term } from "../../texts/texts.svelte";
  import { titleOf } from "../../texts/titles";
  import OtherButtons from "./OtherButtons.svelte";
  import Palette from "./Palette.svelte";

  const { session }: { session: Session } = $props();

  const profile = $derived(session.profile);
  const isEditable = $derived(profile !== null && (profile.isUsed || isEmpty(profile)));
  const isBusy = $derived(session.work !== null);
  const buttonName = $derived(term("key", session.button));
  const key = $derived(profile ? sentBy(session.button, profile) : "");
  const others = $derived(profile ? BUTTONS.filter((name) => sentBy(name, profile) !== USUAL_MAPPING[name]) : []);
  const sorted = $derived([...others].sort((one, other) => term("key", one).localeCompare(term("key", other))));
  const canSwap = $derived(SWAPPING_BUTTONS.some((name) => name === session.button));
  const needsSwitch = $derived(
    session.finished !== null && !session.finished.profiles.includes(session.activeProfile ?? 0));
  /** The buttons whose line in the drawing says what they send. */
  const explained = $derived.by(() => {
    if (isPhone.current) return [];
    return hasRoomBeside.current ? others : others.filter((name) => !needsRoomBeside(name));
  });
  const callouts = $derived(calloutsFor(explained));
  /** On a phone, P1 and P2 have large buttons that say it. Below the drawing, there is room for all of them. */
  const isListShown = $derived.by(() => {
    if (isPhone.current) return others.some((name) => name !== "P1" && name !== "P2");
    return isStacked.current ? others.length > 0 : explained.length < others.length;
  });
  const isUnsaved = $derived(session.isChanged(session.button));
  /** What the button sends as long as nothing is saved. */
  const keyBefore = $derived.by(() => {
    const before = session.original?.profiles[session.shown - 1];
    return before ? term("key", sentBy(session.button, before)) : "";
  });

  function look(button: Button): string {
    if (session.arriving.has(button)) return "down";
    if (session.isChanged(button)) return "unsaved";
    return others.includes(button) ? "other" : "";
  }

  const sent = (button: Button) => term("key", profile ? sentBy(button, profile) : "");
  const sends = (button: Button) => t("drawing.sends", { button: term("key", button), key: sent(button) });

  function stateOf(number: number): { text: string; look: string } {
    const isActive = number === session.activeProfile;
    if (session.countChanges(number)) {
      // on a phone, there is only room for what matters more
      const isBothShown = isActive && !isPhone.current;
      return { text: isBothShown ? t("profile.active_changed") : t("profile.changed"), look: "changed" };
    }
    if (isActive) return { text: t("profile.active"), look: "active" };
    return { text: t("profile.number", { number }), look: "" };
  }

  const range = ([start, end]: Range) => (start ? t("profiles.range", { start, end }) : String(end));
  const both = (ranges: readonly [Range, Range] | null) =>
    ranges ? t("profiles.left_right", { left: range(ranges[0]), right: range(ranges[1]) }) : t("profiles.default");

  function vibration(values: readonly number[] | null): string {
    if (!values) return t("profiles.default");
    const parts = values.map((value, index) => {
      const strength = strengthRange(value);
      const shown = strength ? t("percent", { percent: range(strength) }) : t("profiles.unknown_value", { value });
      return `${term("motor", MOTORS[index] ?? "")} ${shown}`;
    });
    return sentence(parts.join(", "));
  }

  function options(names: readonly string[] | null): string {
    if (!names) return t("profiles.default");
    return names.length ? sentence(listing(names.map((name) => term("option", name)))) : t("profiles.none");
  }

  function rename(event: Event & { currentTarget: HTMLInputElement }): void {
    session.setName(event.currentTarget.value);
    if (!session.problem) event.currentTarget.value = session.profile?.name ?? "";
  }
</script>

{#snippet lines()}
  {#each callouts as { button, line, at, anchor } (button)}
    {const isNew = $derived(session.isChanged(button))}
    <path class={["line", isNew && "new"]} d={line} />
    <text class={["call", anchor, isNew && "new"]} x={at[0]} y={at[1]}>{t("drawing.call", { key: sent(button) })}</text>
  {/each}
{/snippet}

{#snippet profiles()}
  <div class="profiles" role="tablist" aria-label={t("profile.list")}>
    {#each session.current?.profiles ?? [] as { number, ...rest } (number)}
      {const state = $derived(stateOf(number))}
      <button
        class="profile press" role="tab" aria-selected={session.shown === number} data-profile={number}
        onclick={() => (session.shown = number)}>
        <span class="lights">
          {#each [1, 2, 3] as light (light)}<i class={{ on: light === number }}></i>{/each}
        </span>
        <b>{titleOf({ number, ...rest })}</b>
        <small class={state.look}>{state.text}</small>
      </button>
    {/each}
  </div>
{/snippet}

{#snippet drawing()}
  <Drawing
    light={session.shown} {look} label={sends} selected={session.button}
    onselect={(button) => (session.button = button)} sticks={session.sticks} inFront={lines} hint={needsSwitch}
    onswitch={session.example ? () => session.switchExampleProfile() : undefined} isFaded={session.link !== "open"} />
{/snippet}

{#snippet otherButtons()}
  {#if isPhone.current && isEditable}<OtherButtons {session} sends={sent} />{/if}
{/snippet}

{#snippet reset()}
  {#if key !== USUAL_MAPPING[session.button] && !isBusy}
    <button class="quiet" onclick={() => session.setKey(USUAL_MAPPING[session.button])}>{t("profiles.reset")}</button>
  {/if}
{/snippet}

{#snippet before()}
  <p class="unsaved-text little">{isUnsaved ? t("profiles.before", { key: keyBefore }) : ""}</p>
{/snippet}

{#snippet choice()}
  {#if profile && isEditable}
    <div class="head sends">
      <div>
        <h2>{sends(session.button)}</h2>
        {#if !isPhone.current}{@render before()}{/if}
      </div>
      {#if !isPhone.current}{@render reset()}{/if}
    </div>
    <Palette
      name={buttonName} value={key} {canSwap} disabled={isBusy} onchoose={(wanted) => session.setKey(wanted)} />
    {#if isPhone.current && (isUnsaved || key !== USUAL_MAPPING[session.button])}
      <div class="head afterwards">{@render before()}{@render reset()}</div>
    {/if}
  {:else}
    <h2>{t("profile.unreadable")}</h2>
    <p>{t("profiles.unreadable", { number: session.shown })}</p>
  {/if}
{/snippet}

{#snippet rest()}
  {#if profile && isEditable}
    <hr class="between">
    {#if isEmpty(profile)}<p class="muted">{t("profiles.is_empty")}</p>{/if}
    {#if isListShown}
      <div>
        <span class="muted little">{t("profiles.different", { number: session.shown })}</span>
        <ul>
          {#each sorted as button (button)}
            <li>
              <button onclick={() => (session.button = button)}>
                <b>{term("key", button)}</b>
                <span>{t("drawing.call", { key: sent(button) })}</span>
                {#if session.isChanged(button)}<span class="new">{t("profiles.new")}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <label class="group">
      <span class="muted little">{t("profiles.name", { number: session.shown })}</span>
      <input
        maxlength={NAME_LENGTH} value={profile.name} disabled={isBusy} autocomplete="off" spellcheck="false"
        placeholder={t("profile.number", { number: session.shown })} onchange={rename}>
    </label>
    {#if profile.isUsed}
      <details>
        <summary><span>{t("profiles.more")}</span><Icon name="more" /></summary>
        <dl>
          <dt>{t("profiles.sticks")}</dt><dd>{both(profile.sticks)}</dd>
          <dt>{t("profiles.triggers")}</dt><dd>{both(profile.triggers)}</dd>
          <dt>{t("profiles.vibration")}</dt><dd>{vibration(profile.vibration)}</dd>
          <dt>{t("profiles.options")}</dt><dd>{options(profile.options)}</dd>
        </dl>
        <p class="muted little">{t("profiles.only_shown")}</p>
      </details>
    {/if}
  {/if}
{/snippet}

<Workspace {session} head={profiles} {drawing} below={otherButtons} first={choice} second={rest} />

<style>
  .profiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
  .profile {
    display: grid;
    grid-template-columns: 15px 1fr;
    column-gap: 12px;
    align-content: center;
    align-items: center;
    min-height: 56px;
    text-align: left;
    border: 0;
    border-radius: var(--round);
    box-shadow: inset 0 0 0 1px var(--line);
    background: none;
    padding: 0 12px;
  }
  .profile[aria-selected="true"] { background: var(--shell); box-shadow: inset 0 0 0 2px var(--select); }
  .profile :is(b, small) { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .profile b { font-family: var(--head); line-height: 20px; }
  .profile small { grid-column: 2; color: var(--muted); font-size: 13px; line-height: 18px; }
  .profile small.changed { color: var(--unsaved); }
  .profile small.active { color: var(--live); }
  .lights { grid-row: span 2; display: grid; gap: 4px; justify-items: center; }
  .lights i { width: 5px; height: 5px; border-radius: 50%; background: var(--control); }
  .lights i.on { width: 9px; height: 9px; background: var(--ink); }

  .line { fill: none; stroke: var(--ink); stroke-width: 1.1; }
  .line.new { stroke: var(--unsaved); }
  .call { font-weight: 600; font-size: 10.5px; }
  .call.start { text-anchor: start; }
  .call.end { text-anchor: end; }
  .call.new { fill: var(--unsaved); }

  /* so that the keys stay where they are when the line below the name comes */
  .sends { min-height: 48px; }
  .afterwards { align-items: center; }
  .afterwards p { flex: 1; }
  .afterwards p::first-letter { text-transform: uppercase; }

  li { border-bottom: 1px solid var(--sunk); }
  li button {
    display: grid;
    grid-template-columns: 4em 1fr auto;
    gap: 12px;
    align-items: center;
    min-height: 44px;
    border: 0;
    border-radius: var(--round);
    background: none;
    text-align: left;
    padding: 0;
    width: 100%;
  }
  li .new { color: var(--unsaved); font-size: 13px; font-weight: 700; }
  input {
    min-height: 44px;
    background: var(--desk);
    border: 1px solid var(--control);
    border-radius: var(--round);
    padding: 0 12px;
    width: 100%;
  }
  input:disabled { border-color: var(--line); color: var(--muted); }
  summary {
    min-height: 44px;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    cursor: pointer;
  }
  summary::-webkit-details-marker { display: none; }
  details[open] summary :global(svg) { transform: rotate(180deg); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 4px 16px; margin: 4px 0 12px; }
  dd { text-align: right; }

  @media (hover: hover) and (pointer: fine) {
    .profile:not([aria-selected="true"]):hover { background: var(--sunk); }
    .profile:not([aria-selected="true"]):hover small:not(.changed, .active) { color: var(--ink); }
    /* the shadow is a margin around the words that takes no room */
    li button:hover { background: var(--sunk); box-shadow: 8px 0 0 var(--sunk), -8px 0 0 var(--sunk); }
  }
  @media (width < 720px) {
    .profiles { padding: 8px 16px 4px; }
    /* the large buttons above say it already */
    .sends { position: absolute; width: 1px; height: 1px; min-height: 0; overflow: hidden; clip-path: inset(50%); }
  }
  @media (width < 480px) {
    .profile { padding: 0 8px; column-gap: 8px; }
  }
  @media (width < 360px) {
    .profiles { gap: 6px; }
    .profile { padding: 0 6px; column-gap: 6px; }
  }
</style>
