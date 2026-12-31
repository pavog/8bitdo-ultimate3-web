<script lang="ts">
  import type { Session } from "../../state/session.svelte";
  import { isPhone } from "../../state/window.svelte";
  import { explain, t } from "../../texts/texts.svelte";
  import BackupDetails from "./BackupDetails.svelte";
  import BackupList from "./BackupList.svelte";

  const { session }: { session: Session } = $props();

  let fileInput: HTMLInputElement;
  const selected = $derived(session.backups.selected);
  const canBackUp = $derived(session.record !== null && session.link === "open" && !session.work);

  async function openFile(): Promise<void> {
    const file = fileInput.files?.[0];
    fileInput.value = "";                                    // so that the same file can be chosen again
    if (file) await session.openFile(file);
  }
</script>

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
    {#if selected}<BackupList {session} {selected} />{/if}
  </div>
  {#if !selected}
    <section class="details none">
      <h2>{t("backups.none")}</h2>
      <p>{canBackUp ? t("backups.none_meaning") : t("backups.none_unconnected")}</p>
    </section>
  {:else if !isPhone.current}
    <section class="details"><BackupDetails {session} backup={selected} /></section>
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

  .details { background: var(--shell); min-width: 0; }
  .none { padding: 24px 32px; display: grid; gap: 8px; align-content: start; }
  .none p { max-width: 60ch; }

  @media (width < 1232px) {
    .list { padding: 24px; }
    .none { padding: 24px; }
  }
  @media (720px <= width < 996px) {
    .list { padding-inline: 16px; }
    .making .button { flex: 1 0 100%; }
    /* below each other, two filled buttons would be too heavy */
    .making .button:last-child { background: none; text-decoration: underline; text-underline-offset: 4px; }
  }
  @media (width < 720px) {
    .backups { display: block; }
    .list { border: 0; padding: 16px 16px 24px; gap: 16px; }
    .none { background: none; padding: 0 16px 24px; }
  }
</style>
