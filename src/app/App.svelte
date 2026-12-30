<script lang="ts">
  import BackupsPage from "../pages/backups/BackupsPage.svelte";
  import HomePage from "../pages/home/HomePage.svelte";
  import ProfilesPage from "../pages/profiles/ProfilesPage.svelte";
  import StartPage from "../pages/start/StartPage.svelte";
  import VibrationPage from "../pages/vibration/VibrationPage.svelte";
  import { Session } from "../state/session.svelte";
  import { VibrationTest } from "../state/vibration.svelte";
  import { t } from "../texts/texts.svelte";
  import Bar from "./Bar.svelte";
  import Menu from "./Menu.svelte";

  const session = new Session();
  const vibration = new VibrationTest(session);
  const wouldLoseSomething = $derived(!session.isExample && (session.editor.changeCount > 0 || session.work !== null));

  $effect(() => session.watch());
  // the motors must not go on while nobody looks at the page that can stop them
  $effect(() => {
    if (session.page !== "vibration") vibration.stop();
  });
</script>

<svelte:head><title>{t("app.title")}</title></svelte:head>
<svelte:document onvisibilitychange={() => { if (document.hidden) vibration.stop(); }} />
<svelte:window
  onstorage={() => session.backups.load()}
  onbeforeunload={(event) => { if (wouldLoseSomething) event.preventDefault(); }} />

<div class="app">
  <Menu {session} />
  <main>
    {#if session.page === "backups"}
      <BackupsPage {session} />
    {:else if !session.record}
      <StartPage {session} page={session.page} />
    {:else if session.page === "profiles"}
      <ProfilesPage {session} />
    {:else if session.page === "home"}
      <HomePage {session} />
    {:else}
      <VibrationPage {session} {vibration} />
    {/if}
    <Bar {session} />
  </main>
</div>

<style>
  .app { min-height: 100dvh; display: grid; grid-template-columns: 216px minmax(0, 1fr); }
  main {
    /* what the message bar covers at the moment */
    --bar-room: 0px;
    display: flex;
    flex-direction: column;
    min-width: 0;
    overflow: clip;                  /* the bar comes from below the page, that is no reason to scroll */
  }
  main:has(> :global(footer)) { --bar-room: var(--bar-height); }

  @media (width < 1232px) {
    .app { grid-template-columns: 96px minmax(0, 1fr); }
  }
  @media (width < 720px) {
    /* not a grid: in there, the bar at the top could not leave its row and would scroll away */
    .app { display: flex; flex-direction: column; }
    main { flex: 1; padding-bottom: var(--tabs-height); }
  }
</style>
