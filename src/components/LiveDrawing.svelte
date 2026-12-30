<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Button } from "../core/config";
  import type { Stick } from "../demo/controller";
  import type { Session } from "../state/session.svelte";
  import { t, term } from "../texts/texts.svelte";
  import Drawing from "./Drawing.svelte";

  interface Props {
    session: Session;
    look: (button: Button) => string;
    behind?: Snippet;
    inFront?: Snippet;
  }

  const { session, look, behind, inFront }: Props = $props();

  const FULL_WAY = 40;               // pixels from the middle of a stick to its edge
  const STILL = 4;                   // pixels that a finger moves without wanting to

  let keyIsOn: Button | null = null;
  let isPointerDown = false;
  let grabbed: { stick: Stick; x: number; y: number } | null = null;

  function hold(button: Button, event?: PointerEvent): void {
    session.demo?.hold(button);
    if (!event) {
      keyIsOn = button;
      return;
    }
    isPointerDown = true;
    grabbed = button === "L3" || button === "R3" ? { stick: button, x: event.clientX, y: event.clientY } : null;
  }

  function drag(event: PointerEvent): void {
    if (!grabbed) return;
    const [right, down] = [event.clientX - grabbed.x, event.clientY - grabbed.y];
    const distance = Math.hypot(right, down);
    if (distance < STILL) return;
    const scale = Math.max(distance, FULL_WAY);
    session.demo?.move(grabbed.stick, [right / scale, -down / scale]);
  }

  function letGo(): void {
    if (!isPointerDown) return;
    isPointerDown = false;
    grabbed = null;
    session.demo?.letGo();
  }

  function releaseKey(button: Button): void {
    if (keyIsOn !== button) return;
    keyIsOn = null;
    session.demo?.letGo();
  }
</script>

<svelte:window onpointermove={drag} onpointerup={letGo} onpointercancel={letGo} />

{#if session.demo}
  <Drawing
    light={session.activeProfile} {look} sticks={session.sticks} {behind} {inFront} onhold={hold}
    onrelease={releaseKey}
    label={(button) => t("drawing.press", { button: term("key", button) })}
    onswitch={() => session.switchDemoProfile()} />
{:else}
  <Drawing
    light={session.activeProfile} {look} sticks={session.sticks} {behind} {inFront}
    isFaded={session.link !== "open"} />
{/if}
