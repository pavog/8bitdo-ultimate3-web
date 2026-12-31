<script lang="ts">
  import { cubicOut, quintOut } from "svelte/easing";
  import { prefersReducedMotion } from "svelte/motion";
  import { fly } from "svelte/transition";
  import type { Session } from "../state/session.svelte";
  import { isPhone } from "../state/window.svelte";
  import { explain, listing, t, term } from "../texts/texts.svelte";
  import { timeOf, whenOf } from "../texts/times";

  interface Action {
    text: string;
    isMain?: boolean;
    run: () => void;
  }

  /** The one thing that the bar says at the moment. */
  interface Message {
    /** Which colour is above it: changed, busy, done or lost. */
    look: "changed" | "busy" | "done" | "lost";
    first: string;
    second: string;
    isWarning?: boolean;
    actions?: readonly Action[];
  }

  const { session }: { session: Session } = $props();

  const editor = $derived(session.editor);
  const profiles = (numbers: readonly number[]) => t("bar.profile", { numbers: listing(numbers) });
  const where = (numbers: readonly number[]) => t("bar.where", { profiles: profiles(numbers) });

  /** What matters most comes first. */
  const message = $derived.by((): Message | null => {
    if (session.work) return working();
    if (session.problem && session.link !== "none") return failed(session.problem);
    if (session.finished) return finished(session.finished);
    if (session.page === "backups" && session.backups.deleted) return deleted(session.backups.deleted.time);
    if (session.link === "lost" && session.lostAt) return lost(session.lostAt);
    if (session.link === "connecting" && session.record) {
      return { look: "busy", first: t("bar.connecting"), second: t("bar.keep_cable") };
    }
    return session.page === "profiles" && editor.changeCount ? changed() : null;
  });

  function working(): Message {
    const texts = {
      saving: t("bar.saving", { profiles: profiles(editor.changedProfiles) }),
      restoring: t("bar.restoring"),
      undoing: t("bar.undoing"),
    };
    const second = session.isExample ? t("bar.only_example") : t("bar.keep_cable");
    return { look: "busy", first: session.work ? texts[session.work] : "", second };
  }

  function failed(problem: NonNullable<Session["problem"]>): Message {
    const { what, meaning, remedy } = explain(problem);
    const dismiss = { text: t("bar.dismiss"), run: () => session.dismissProblem() };
    return { look: "lost", first: what, second: `${meaning} ${remedy}`, actions: [dismiss] };
  }

  function finished({ work, profiles: numbers }: NonNullable<Session["finished"]>): Message {
    const isActive = !numbers.length || numbers.includes(session.activeProfile ?? 0);
    const actions: Action[] = [];
    if (session.page === "profiles" && isActive) actions.push({ text: t("bar.test"), run: () => session.open("home") });
    if (work !== "undoing") actions.push({ text: t("bar.undo"), run: () => void session.undo() });
    if (work === "saving" && isActive && isPhone.current) {
      return { look: "done", first: t("bar.saved_short"), second: where(numbers), actions };
    }
    const savedShort = `${t("bar.saved_short")} ${where(numbers)}`;
    const texts = {
      saving: isPhone.current ? savedShort : t("bar.saved", { profiles: profiles(numbers) }),
      restoring: t("bar.restored"),
      undoing: t("bar.undone"),
    };
    const usual = session.isExample ? t("bar.only_example") : t("bar.backup_there");
    const second = isActive ? usual : t("bar.not_active", { number: numbers[0] ?? 1 });
    return { look: "done", first: texts[work], second, actions };
  }

  function deleted(time: Date): Message {
    const undo = { text: t("bar.undo"), run: () => session.backups.undelete() };
    const first = t("bar.deleted", { time: whenOf(time) });
    return { look: "busy", first, second: t("bar.deleted_meaning"), actions: [undo] };
  }

  function lost(at: Date): Message {
    const second = editor.changeCount ? t("bar.lost_changes") : t("bar.lost_remedy");
    return { look: "lost", first: t("bar.lost", { time: timeOf(at) }), second };
  }

  function changed(): Message {
    const count = editor.changeCount;
    const changes = count === 1 ? t("bar.changes.one") : t("bar.changes.many", { count });
    const place = where(editor.changedProfiles);
    const actions = [
      { text: t("bar.discard"), run: () => session.discard() },
      { text: t("bar.save"), isMain: true, run: () => void session.save() },
    ];
    const { missing } = editor;
    if (missing) {
      const keys = listing(missing.keys.map((key) => term("key", key)));
      const second = t("bar.missing", { number: missing.number, keys });
      return { look: "changed", first: `${changes} ${place}`, second, isWarning: true, actions };
    }
    if (isPhone.current) return { look: "changed", first: changes, second: place, actions };
    return { look: "changed", first: `${changes} ${place}`, second: t("bar.backup_first"), actions };
  }

  /** The bar comes from below. Whoever wants less motion sees it appear in its place. */
  function rise(node: Element, { duration }: { duration: number }) {
    if (prefersReducedMotion.current) return fly(node, { duration, easing: cubicOut });
    return fly(node, { y: "100%", opacity: 1, duration, easing: quintOut });
  }
</script>

{#if message}
  <footer class={[message.look, session.work && "working"]} role="status" in:rise={{ duration: 220 }} out:rise={{ duration: 160 }}>
    {#if session.work}<div class="progress"></div>{/if}
    <div class="words">
      <p class="first">{message.first}</p>
      <p class={["little", message.isWarning ? "unsaved-text" : "muted"]}>{message.second}</p>
    </div>
    {#if message.actions?.length}
      <div class="buttons">
        {#each message.actions as { text, isMain, run } (text)}
          <button class={["button", isMain && "primary"]} onclick={run}>{text}</button>
        {/each}
      </div>
    {/if}
  </footer>
{/if}

<style>
  footer {
    position: sticky;
    bottom: 0;
    z-index: 2;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px 20px;
    min-height: var(--bar-height);
    padding: 8px 32px;
    background: var(--shell);
    border-top: 3px solid var(--select);
  }
  .working { border-color: var(--line); }
  .changed { border-color: var(--unsaved); }
  .done { border-color: var(--live); }
  .lost { border-color: var(--error); }
  .first { font-weight: 700; line-height: 20px; }
  .little { line-height: 18px; }
  .buttons { display: flex; gap: 8px; flex: none; }
  .progress {
    position: absolute;
    inset: -3px 0 auto;
    height: 3px;
    background: var(--select);
    transform-origin: left;
    animation: fill 1.2s linear both;
  }
  @keyframes fill { from { transform: scaleX(0); } }
  @media (width < 1232px) {
    footer { padding-inline: 24px; }
  }
  @media (width < 720px) {
    /* a long message has a line of its own above the buttons, a short one has them beside it */
    footer { bottom: var(--tabs-height); flex-wrap: wrap; min-height: 64px; padding: 6px 16px 8px; column-gap: 8px; }
    .words { flex: 1 1 auto; }
    .buttons { flex: 1 0 auto; justify-content: flex-end; }
    .button { padding-inline: 16px; }
    /* the main action is the only one with a colour */
    .button:not(.primary) { background: none; padding-inline: 8px; text-decoration: underline; text-underline-offset: 4px; }
  }
</style>
