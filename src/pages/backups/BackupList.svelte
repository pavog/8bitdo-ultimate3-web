<script lang="ts">
  import { tick } from "svelte";
  import { differentProfiles } from "../../core/changes";
  import type { Backup } from "../../state/backups.svelte";
  import type { Session } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { t } from "../../texts/texts.svelte";
  import { dayOf, timeOf } from "../../texts/times";
  import BackupDetails from "./BackupDetails.svelte";

  /** All backups by their day. On a phone, the selected one shows its details below its entry. */
  const { session, selected }: { session: Session; selected: Backup } = $props();

  const days = $derived(Map.groupBy(session.backups.all, ({ time }) => dayOf(time)));

  const reasonOf = ({ reason, file = "" }: Backup) => t(`backups.reason.${reason}`, { file });

  function differenceOf({ record }: Backup): string {
    if (!session.record) return "";
    const count = differentProfiles(session.record, record).length;
    return count ? t("backups.different", { count }) : t("backups.same");
  }

  /** On a phone, the details of another entry close, which may move this one away. */
  async function select(backup: Backup, entry: HTMLElement): Promise<void> {
    session.backups.select(backup.id);
    await tick();
    if (isPhone.current) entry.parentElement?.scrollIntoView({ block: "nearest" });
  }
</script>

<nav aria-label={t("backups.list")}>
  {#each days as [day, backups] (day)}
    <h2>{day}</h2>
    {#each backups as backup (backup.id)}
      {const isSelected = $derived(backup.id === selected.id)}
      <div class={["entry", isSelected && "selected"]}>
        <button aria-pressed={isSelected} onclick={(event) => select(backup, event.currentTarget)}>
          <b>{timeOf(backup.time)}</b>
          <small>{reasonOf(backup)}</small>
          <span class="difference little">{differenceOf(backup)}</span>
        </button>
        {#if isSelected && isPhone.current}<BackupDetails {session} {backup} />{/if}
      </div>
    {/each}
  {/each}
</nav>

<style>
  nav { display: grid; gap: 4px; }
  h2 { font-size: 15px; line-height: 28px; color: var(--muted); }
  h2:not(:first-child) { margin-top: 16px; }
  .entry { border-radius: var(--round); }
  .entry.selected { background: var(--shell); box-shadow: inset 0 0 0 2px var(--select); }
  button {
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
  b { line-height: 20px; }
  small { color: var(--muted); font-size: 13px; line-height: 18px; }
  .difference { grid-area: 1 / 2 / 3 / 3; color: var(--muted); }
  .selected .difference { color: var(--ink); }

  @media (hover: hover) and (pointer: fine) {
    .entry:not(.selected) button:hover { background: var(--sunk); }
    button:hover :is(small, .difference) { color: var(--ink); }
  }
</style>
