<script lang="ts">
  import type { Snippet } from "svelte";
  import type { Button } from "../core/config";
  import type { Stick } from "../core/live";
  import type { Session } from "../state/session.svelte";
  import { t, term } from "../texts/texts.svelte";
  import type { Look } from "./Drawing.svelte";
  import Drawing from "./Drawing.svelte";

  interface Props {
    session: Session;
    look: (button: Button) => Look;
    inFront?: Snippet;
  }

  const { session, look, inFront }: Props = $props();

  const FULL_WAY = 40;               // pixels from the middle of a stick to its edge
  const STILL = 4;                   // pixels that a finger moves without wanting to

  let keyIsOn: Button | null = null;
  let isPointerDown = false;
  let grabbed: { stick: Stick; x: number; y: number } | null = null;

  function hold(button: Button, event?: PointerEvent): void {
    session.example?.hold(button);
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
    session.example?.move(grabbed.stick, [right / scale, -down / scale]);
  }

  function letGo(): void {
    if (!isPointerDown) return;
    isPointerDown = false;
    grabbed = null;
    session.example?.letGo();
  }

  function releaseKey(button: Button): void {
    if (keyIsOn !== button) return;
    keyIsOn = null;
    session.example?.letGo();
  }
</script>

<svelte:window onpointermove={drag} onpointerup={letGo} onpointercancel={letGo} />

{#if session.example}
  <Drawing
    light={session.activeProfile} {look} sticks={session.live.sticks} {inFront} onhold={hold}
    onrelease={releaseKey}
    label={(button) => t("drawing.press", { button: term("key", button) })}
    onswitch={() => session.switchExampleProfile()} />
{:else}
  <Drawing
    light={session.activeProfile} {look} sticks={session.live.sticks} {inFront}
    isFaded={session.link !== "open"} />
{/if}
