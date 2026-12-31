<script lang="ts">
  import { tick } from "svelte";
  import { isSameProfile } from "../../core/changes";
  import type { Configuration, Profile } from "../../core/config";
  import { changedButtons, decode } from "../../core/config";
  import type { Backup } from "../../state/backups.svelte";
  import { fileName } from "../../state/backups.svelte";
  import type { Session } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { explain, listing, modeName, t, term } from "../../texts/texts.svelte";
  import { titleOf } from "../../texts/titles";
  import { dayOf, timeOf, whenOf } from "../../texts/times";

  const { session }: { session: Session } = $props();

  const CABLE = "cable";

  let fileInput: HTMLInputElement;
  const backups = $derived(session.backups);
  const selected = $derived(backups.selected);
  const then = $derived(selected && decode(selected.record));
  const now = $derived(session.editor.original);
  const replaced = $derived(then ? then.profiles.filter((profile) => isReplacing(profile, now)) : []);
  const staying = $derived(then ? then.profiles.filter((profile) => !isReplacing(profile, now)) : []);
  const canBackUp = $derived(session.record !== null && session.link === "open" && !session.work);
  const days = $derived(Map.groupBy(backups.all, ({ time }) => dayOf(time)));

  /** Why the backup cannot be restored, or `null` if it can. */
  const obstacle = $derived.by(() => {
    if (!selected) return null;
    if (session.work) return t("backups.why.busy");
    if (session.hasProfilesOf(selected.record)) return t("backups.why.same");
    if (!session.record) return t("backups.why.none");
    if (session.link !== "open") return t("backups.why.lost");
    return session.editor.changeCount ? t("backups.why.changes") : null;
  });
  const effect = $derived.by(() => {
    if (!now) return t("backups.content");
    if (!replaced.length) return t("backups.changes.none");
    const profiles = t("bar.profile", { numbers: listing(replaced.map(({ number }) => number)) });
    return replaced.length === 1 ? t("backups.changes.one", { profiles }) : t("backups.changes.many", { profiles });
  });
  /** The profiles that stay as they are, in one sentence. */
  const stay = $derived.by(() => {
    const names = staying.map((profile) => t("backups.named", { number: profile.number, name: titleOf(profile) }));
    const profiles = listing(names);
    return names.length === 1 ? t("backups.stay.one", { profiles }) : t("backups.stay.many", { profiles });
  });

  const reasonOf = ({ reason, file = "" }: Backup) => t(`backups.reason.${reason}`, { file });
  const profileNow = (number: number) => now?.profiles.find((profile) => profile.number === number);

  /** Whether the controller has something else in the place of this profile. */
  function isReplacing(profile: Profile, current: Configuration | null): boolean {
    const other = current?.profiles.find(({ number }) => number === profile.number);
    return other !== undefined && !isSameProfile(profile, other);
  }

  function differenceOf({ record }: Backup): string {
    if (!now) return "";
    const count = decode(record).profiles.filter((profile) => isReplacing(profile, now)).length;
    return count ? t("backups.different", { count }) : t("backups.same");
  }

  /** What the buttons of a profile do, unless it is empty. */
  function buttonsOf(profile: Profile): string[] {
    if (!profile.isUsed) return [];
    const changed = profile.mapping ? changedButtons(profile.mapping) : [];
    if (!changed.length) return [t("backups.usual")];
    return changed.map(([button, key]) => t("backups.sends", { button: term("key", button), key: term("key", key) }));
  }

  /** On a phone, the details open below the entry and the ones of another entry close, which may move it away. */
  async function select(backup: Backup, entry: HTMLElement): Promise<void> {
    backups.select(backup.id);
    await tick();
    if (isPhone.current) entry.parentElement?.scrollIntoView({ block: "nearest" });
  }

  function saveFile(backup: Backup): void {
    const url = URL.createObjectURL(new Blob([backup.record.slice()], { type: "application/octet-stream" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: fileName(backup) });
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function openFile(): Promise<void> {
    const file = fileInput.files?.[0];
    fileInput.value = "";                                    // so that the same file can be chosen again
    if (file) await session.openFile(file);
  }
</script>

{#snippet content(title: string, profile: Profile | undefined)}
  <div class="content">
    <p class="muted little">{title}</p>
    {#if profile}
      <h4>{titleOf(profile)}</h4>
      <ul class="little">
        {#each buttonsOf(profile) as line (line)}<li>{line}</li>{/each}
      </ul>
    {/if}
  </div>
{/snippet}

{#snippet comparison()}
  {#each replaced as profile (profile.number)}
    <section class="replaced">
      <div class="head">
        <h3>{t("profile.number", { number: profile.number })}</h3>
        <b class="little">{t("backups.replaced")}</b>
      </div>
      <div class="change">
        {@render content(isPhone.current ? t("backups.current_short") : t("backups.current"), profileNow(profile.number))}
        <span class="arrow muted" aria-hidden="true">→</span>
        {@render content(isPhone.current ? t("backups.after_short") : t("backups.after"), profile)}
      </div>
    </section>
  {/each}
  {#if now && isPhone.current}
    {#if staying.length}<p class="muted little">{stay}</p>{/if}
  {:else}
    <ul class="staying">
      {#each staying as profile (profile.number)}
        <li>
          <span class="muted">{t("profile.number", { number: profile.number })}</span>
          <span>{[titleOf(profile), ...buttonsOf(profile)].join(", ")}</span>
          {#if now}<span class="muted little">{t("backups.stays")}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet actions(backup: Backup)}
  <div class="actions">
    <button
      class="button primary" disabled={obstacle !== null} title={obstacle ?? undefined}
      onclick={() => session.restore(backup)}>
      {t("backups.restore")}
    </button>
    <button class="button" onclick={() => saveFile(backup)}>{t("backups.save_file")}</button>
    <p class="muted little">{obstacle ?? t("backups.backup_first")}</p>
    <button class="quiet" onclick={() => backups.delete(backup)}>{t("backups.delete")}</button>
  </div>
{/snippet}

{#snippet otherMode()}
  {#if then && then.mode !== CABLE}
    <p class="unsaved-text">{t("backups.other_mode", { mode: modeName(then.mode) })}</p>
  {/if}
{/snippet}

<div class="backups">
  <div class="list">
    <header>
      <h1>{t("backups.title")}</h1>
      <p class="muted">{session.isExample ? t("backups.meaning_example") : t("backups.meaning")}</p>
    </header>
    <div class="making">
      <input bind:this={fileInput} type="file" accept=".bin" hidden onchange={openFile}>
      <button
        class={["button", !selected && "primary"]} disabled={!canBackUp}
        title={canBackUp ? undefined : t("backups.needs_controller")} onclick={() => session.backUp()}>
        {t("backups.now")}
      </button>
      <button class="button" onclick={() => fileInput.click()}>{t("backups.open_file")}</button>
    </div>
    {#if session.problem && session.link === "none"}
      {const { what, meaning, remedy } = $derived(explain(session.problem))}
      <p class="problem" role="alert"><b>{what}</b> {meaning} {remedy}</p>
    {/if}
    {#if selected}
      <nav aria-label={t("backups.list")}>
        {#each days as [day, list] (day)}
          <h2>{day}</h2>
          {#each list as backup (backup.id)}
            {const isSelected = $derived(backup.id === selected.id)}
            <div class={["entry", isSelected && "selected"]}>
              <button aria-pressed={isSelected} onclick={(event) => select(backup, event.currentTarget)}>
                <b>{timeOf(backup.time)}</b>
                <small>{reasonOf(backup)}</small>
                <span class="difference little">{differenceOf(backup)}</span>
              </button>
              {#if isSelected && isPhone.current}
                <div class="opened">
                  <p><b>{effect}</b></p>
                  {@render otherMode()}
                  {@render comparison()}
                  {@render actions(backup)}
                </div>
              {/if}
            </div>
          {/each}
        {/each}
      </nav>
    {/if}
  </div>
  {#if !selected}
    <section class="details none">
      <h2>{t("backups.none")}</h2>
      <p>{canBackUp ? t("backups.none_meaning") : t("backups.none_unconnected")}</p>
    </section>
  {:else if !isPhone.current}
    <section class="details">
      <div class="shown">
        <header>
          <h2>{whenOf(selected.time)}</h2>
          <p>{effect}</p>
          {@render otherMode()}
        </header>
        <div class="comparison">{@render comparison()}</div>
        {@render actions(selected)}
      </div>
    </section>
  {/if}
</div>

<style>
  .backups { flex: 1; display: grid; grid-template-columns: clamp(264px, 32%, 352px) minmax(0, 1fr); }
  .list {
    padding: 24px 32px;
    border-right: 1px solid var(--line);
    display: grid;
    gap: 20px;
    align-content: start;
  }
  header { display: grid; gap: 4px; }
  header p { line-height: 1.4; }
  .making { display: flex; flex-wrap: wrap; gap: 8px; }
  .making .button { flex: 1; padding-inline: 12px; }
  .problem { padding-left: 16px; border-left: 4px solid var(--error); }

  nav { display: grid; gap: 4px; }
  nav h2 { font-size: 15px; line-height: 28px; color: var(--muted); }
  nav h2:not(:first-child) { margin-top: 16px; }
  .entry { border-radius: var(--round); }
  .entry.selected { background: var(--shell); box-shadow: inset 0 0 0 2px var(--select); }
  .entry > button {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 12px;
    align-content: center;
    align-items: center;
    width: 100%;
    min-height: 64px;
    border: 0;
    border-radius: var(--round);
    background: none;
    text-align: left;
    padding: 8px 16px;
    overflow-wrap: anywhere;
  }
  .entry b { line-height: 20px; }
  .entry small { color: var(--muted); font-size: 13px; line-height: 18px; }
  .difference { grid-area: 1 / 2 / 3 / 3; color: var(--muted); }
  .selected .difference { color: var(--ink); }

  .details { background: var(--shell); min-width: 0; }
  .none { padding: 24px 32px; display: grid; gap: 8px; align-content: start; }
  .none p { max-width: 60ch; }
  /* beside a long list, the details stay in view */
  .shown {
    position: sticky;
    top: 0;
    min-height: calc(100dvh - var(--bar-room));
    display: flex;
    flex-direction: column;
  }
  .shown > header { padding: 24px 32px 20px; }
  .shown h2 { line-height: 34px; }
  .comparison { padding: 0 32px 24px; }

  .replaced { background: var(--desk); border-radius: var(--round); padding: 16px; display: grid; gap: 12px; }
  .replaced + .replaced { margin-top: 8px; }
  .change { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: 16px; }
  .content { display: grid; gap: 4px; align-content: start; }
  .arrow { padding-top: 20px; }
  h4 { margin: 0; font: 700 15px/1.4 var(--head); }
  .content ul { display: grid; gap: 4px; }
  .staying { margin-top: 4px; }
  .staying li {
    display: grid;
    grid-template-columns: 60px minmax(0, 1fr) auto;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--sunk);
  }

  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .actions p { flex: 1; padding-left: 12px; }
  .shown .actions {
    position: sticky;
    bottom: var(--bar-room);
    margin-top: auto;
    min-height: 72px;
    padding: 12px 32px;
    background: var(--shell);
    border-top: 1px solid var(--line);
  }

  @media (hover: hover) and (pointer: fine) {
    .entry:not(.selected) > button:hover { background: var(--sunk); }
    .entry > button:hover :is(small, .difference) { color: var(--ink); }
  }
  @media (width < 1232px) {
    .list { padding: 24px; }
    .shown > header { padding: 24px 24px 20px; }
    .comparison { padding: 0 24px 24px; }
    .none { padding: 24px; }
    .shown .actions { padding: 16px 24px; row-gap: 12px; }
    .shown .actions p { order: -1; flex: 1 0 100%; padding: 0; }
    .actions .quiet { margin-left: auto; }
  }
  @media (720px <= width < 996px) {
    .list { padding-inline: 16px; }
    .making .button { flex: 1 0 100%; }
    /* below each other, two filled buttons would be too heavy */
    .making .button:last-child { background: none; text-decoration: underline; text-underline-offset: 4px; }
    .actions .button { padding-inline: 14px; }
    .staying li { padding-inline: 8px; }
  }
  @media (width < 720px) {
    .backups { display: block; }
    .list { border: 0; padding: 16px 16px 24px; gap: 16px; }
    .none { background: none; padding: 0 16px 24px; }
    .opened { display: grid; gap: 16px; padding: 0 16px 16px; }
    .replaced + .replaced { margin: 0; }
    .actions .primary { flex: 1 0 100%; }
    .actions .button { flex: 1; min-height: 48px; }
    .actions .quiet { margin: 0; }
    .actions p { order: 1; flex: 1 0 100%; padding: 4px 0 0; }
  }
</style>
