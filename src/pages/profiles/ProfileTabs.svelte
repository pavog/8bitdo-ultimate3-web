<script lang="ts">
  import type { Session } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { t } from "../../texts/texts.svelte";
  import { titleOf } from "../../texts/titles";

  /** Which profile is shown, with the lights that the controller has for it. */
  const { session }: { session: Session } = $props();

  const editor = $derived(session.editor);

  function stateOf(number: number): { text: string; look: string } {
    const isActive = number === session.activeProfile;
    if (editor.countChanges(number)) {
      // on a phone, there is only room for what matters more
      const isBothShown = isActive && !isPhone.current;
      return { text: isBothShown ? t("profile.active_changed") : t("profile.changed"), look: "changed" };
    }
    if (isActive) return { text: t("profile.active"), look: "active" };
    return { text: t("profile.number", { number }), look: "" };
  }
</script>

<div class="profiles" role="tablist" aria-label={t("profile.list")}>
  {#each editor.current?.profiles ?? [] as profile (profile.number)}
    {const state = $derived(stateOf(profile.number))}
    <button
      class="profile press" role="tab" aria-selected={editor.shown === profile.number} data-profile={profile.number}
      onclick={() => (editor.shown = profile.number)}>
      <span class="lights">
        {#each [1, 2, 3] as light (light)}<i class={{ on: light === profile.number }}></i>{/each}
      </span>
      <b>{titleOf(profile)}</b>
      <small class={state.look}>{state.text}</small>
    </button>
  {/each}
</div>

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

  @media (hover: hover) and (pointer: fine) {
    .profile:not([aria-selected="true"]):hover { background: var(--sunk); }
    .profile:not([aria-selected="true"]):hover small:not(.changed, .active) { color: var(--ink); }
  }
  @media (width < 720px) {
    .profiles { padding: 8px 16px 4px; }
  }
  @media (width < 480px) {
    .profile { padding: 0 8px; column-gap: 8px; }
  }
  @media (width < 360px) {
    .profiles { gap: 6px; }
    .profile { padding: 0 6px; column-gap: 6px; }
  }
</style>
