<script lang="ts">
  import { copyText } from "../../components/copying";
  import Workspace from "../../components/Workspace.svelte";
  import Drawing from "../../drawing/Drawing.svelte";
  import type { Page, Session } from "../../state/session.svelte";
  import { canConnect, isHandheld, isPhone } from "../../state/window.svelte";
  import { explain, t } from "../../texts/texts.svelte";

  const { session, page }: { session: Session; page: Exclude<Page, "backups"> } = $props();

  let isCopied = $state(false);
  const isConnecting = $derived(session.link === "connecting");
  const problem = $derived(session.problem && explain(session.problem));
  const copyLabel = $derived.by(() => {
    if (isCopied) return t("start.link_copied");
    return isHandheld.current ? t("start.copy_link_handheld") : t("start.copy_link");
  });

  async function copyLink(): Promise<void> {
    isCopied = await copyText(location.href, "link_not_copied", session);
  }
</script>

{#snippet cable()}
  {#if canConnect() && !isPhone.current}<path class="cable" d="M220 24V-6C220 -34 258 -30 258 -60" />{/if}
{/snippet}

{#snippet mark(number: number, x: number, y: number)}
  <g class="mark"><circle cx={x} cy={y} r="8" /><text {x} {y}>{number}</text></g>
{/snippet}

{#snippet marks()}
  {#if canConnect() && !isPhone.current}
    {@render mark(1, 236, -6)}
    {@render mark(2, 246, 50)}
  {/if}
{/snippet}

{#snippet drawing()}
  <Drawing
    behind={cable} inFront={marks}
    look={(button) => (button === "Xbox" && canConnect() ? "waiting" : "")} />
{/snippet}

{#snippet question()}
  {#if problem}
    <div class="problem" role="alert">
      <h1>{problem.what}</h1>
      <p>{problem.meaning} {problem.remedy}</p>
    </div>
  {:else}
    <h1>{t(`start.${page}`)}</h1>
  {/if}
  {#if canConnect()}
    <hr class="beside">
    <p class="limits muted little">{t("start.limits")}</p>
  {/if}
{/snippet}

{#snippet way()}
  {#if canConnect()}
    {#if !problem}
      <ol>
        <li><span class="number">1</span><span>{t("start.step_cable")}</span></li>
        <li><span class="number">2</span><span>{t("start.step_xbox")}</span></li>
        <li><span class="number">3</span><span>{t("start.step_choose")}</span></li>
      </ol>
      {#if session.wasCancelled}<p class="aside" role="status">{t("start.cancelled")}</p>{/if}
    {/if}
    <div class="actions">
      <button class="button primary" disabled={isConnecting} onclick={() => session.connect()}>
        {#if isConnecting}{t("start.connecting")}{:else}{problem ? t("start.connect_again") : t("start.connect")}{/if}
      </button>
      <button class="quiet" disabled={isConnecting} onclick={() => session.startExample()}>{t("start.example")}</button>
    </div>
  {:else}
    <p>{t("start.only_example")}</p>
    <div class="actions">
      <button class="button primary" onclick={() => session.startExample()}>{t("start.example")}</button>
      <button class="button" onclick={copyLink}>{copyLabel}</button>
    </div>
    <p class="muted little">{t("start.private")}</p>
  {/if}
{/snippet}

<Workspace {session} {drawing} first={question} second={way} />

<style>
  h1 { text-wrap: balance; }
  ol { display: grid; gap: 16px; }
  li { display: grid; grid-template-columns: 24px 1fr; gap: 12px; line-height: 24px; }
  .number {
    height: 24px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--desk);
    display: grid;
    place-items: center;
    font-weight: 700;
    font-size: 13px;
  }
  .actions { display: grid; gap: 8px; }
  .problem { border-left: 4px solid var(--error); padding-left: 16px; display: grid; gap: 8px; }
  .problem h1 { font-size: 22px; }
  .aside { border-left: 4px solid var(--unsaved); padding-left: 16px; }
  /* what the page cannot do comes last, if everything is below each other */
  .beside, .limits { order: 1; }
  .cable { fill: none; stroke: var(--ink); stroke-width: 5; stroke-linecap: round; }
  .mark circle { fill: var(--ink); }
  .mark text { fill: var(--desk); }
  @media (720px <= width < 996px) {
    .beside { display: none; }
  }
</style>
