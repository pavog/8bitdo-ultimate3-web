<script lang="ts">
  import Workspace from "../../components/Workspace.svelte";
  import type { Button } from "../../core/config";
  import { isEmpty, sentBy } from "../../core/config";
  import { BUTTONS, NAME_LENGTH, USUAL_MAPPING } from "../../core/format";
  import { needsRoomBeside } from "../../drawing/callouts";
  import type { Look } from "../../drawing/Drawing.svelte";
  import Drawing from "../../drawing/Drawing.svelte";
  import type { Session } from "../../state/session.svelte";
  import { hasRoomBeside, isPhone, isStacked } from "../../state/window.svelte";
  import { t, term } from "../../texts/texts.svelte";
  import Callouts from "./Callouts.svelte";
  import ChangedButtons from "./ChangedButtons.svelte";
  import KeyChoice from "./KeyChoice.svelte";
  import OtherButtons from "./OtherButtons.svelte";
  import ProfileOptions from "./ProfileOptions.svelte";
  import ProfileTabs from "./ProfileTabs.svelte";

  const { session }: { session: Session } = $props();

  const editor = $derived(session.editor);
  const profile = $derived(editor.profile);
  const isEditable = $derived(profile !== null && (profile.isUsed || isEmpty(profile)));
  const others = $derived(profile ? BUTTONS.filter((name) => sentBy(name, profile) !== USUAL_MAPPING[name]) : []);
  const needsSwitch = $derived(
    session.finished !== null && !session.finished.profiles.includes(session.activeProfile ?? 0));
  /** The buttons whose line in the drawing says what they send. */
  const explained = $derived.by(() => {
    if (isPhone.current) return [];
    return hasRoomBeside.current ? others : others.filter((name) => !needsRoomBeside(name));
  });
  /** On a phone, P1 and P2 have large buttons that say it. Below the drawing, there is room for all of them. */
  const isListShown = $derived.by(() => {
    if (isPhone.current) return others.some((name) => name !== "P1" && name !== "P2");
    return isStacked.current ? others.length > 0 : explained.length < others.length;
  });

  function look(button: Button): Look {
    if (session.live.arriving.has(button)) return "down";
    if (editor.isChanged(button)) return "unsaved";
    return others.includes(button) ? "other" : "";
  }

  const sends = (button: Button) => term("key", profile ? sentBy(button, profile) : "");
  const label = (button: Button) => t("drawing.sends", { button: term("key", button), key: sends(button) });

  function rename(event: Event & { currentTarget: HTMLInputElement }): void {
    session.setName(event.currentTarget.value);
    if (!session.problem) event.currentTarget.value = editor.profile?.name ?? "";
  }
</script>

{#snippet tabs()}
  <ProfileTabs {session} />
{/snippet}

{#snippet callouts()}
  <Callouts {session} buttons={explained} {sends} />
{/snippet}

{#snippet drawing()}
  <Drawing
    light={editor.shown} {look} {label} selected={editor.button} onselect={(button) => (editor.button = button)}
    sticks={session.live.sticks} inFront={callouts} hint={needsSwitch}
    onswitch={session.example ? () => session.switchExampleProfile() : undefined} isFaded={session.link !== "open"} />
{/snippet}

{#snippet otherButtons()}
  {#if isPhone.current && isEditable}<OtherButtons {session} {sends} />{/if}
{/snippet}

{#snippet choice()}
  {#if profile && isEditable}
    <KeyChoice {session} {profile} />
  {:else}
    <h2>{t("profile.unreadable")}</h2>
    <p>{t("profiles.unreadable", { number: editor.shown })}</p>
  {/if}
{/snippet}

{#snippet rest()}
  {#if profile && isEditable}
    <hr class="between">
    {#if isEmpty(profile)}<p class="muted">{t("profiles.is_empty")}</p>{/if}
    {#if isListShown}<ChangedButtons {session} buttons={others} {sends} />{/if}
    <label class="group">
      <span class="muted little">{t("profiles.name", { number: editor.shown })}</span>
      <input
        maxlength={NAME_LENGTH} value={profile.name} disabled={session.work !== null} autocomplete="off"
        spellcheck="false" placeholder={t("profile.number", { number: editor.shown })} onchange={rename}>
    </label>
    {#if profile.isUsed}<ProfileOptions {profile} />{/if}
  {/if}
{/snippet}

<Workspace {session} head={tabs} {drawing} below={otherButtons} first={choice} second={rest} />

<style>
  input {
    min-height: 44px;
    background: var(--desk);
    border: 1px solid var(--control);
    border-radius: var(--round);
    padding: 0 12px;
    width: 100%;
  }
  input:disabled { border-color: var(--line); color: var(--muted); }
</style>
