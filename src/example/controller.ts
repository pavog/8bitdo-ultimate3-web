/** A controller that only exists on this page, for trying out everything without a real one. */
import type { Button } from "../core/config";
import { changeProfile, decode, withChecksum, withHeaderOf } from "../core/config";
import type { Controller, ControllerEvents } from "../core/controller";
import type { InputState } from "../core/gip";
import type { Direction } from "../core/live";
import { GIP, INPUT_BITS, MODEL, PROTOCOL, RECORD, USUAL_MAPPING } from "../core/format";

export type Stick = "L3" | "R3";

const CABLE_MODE = 2;
const BLOCK_TIME = 60;               // milliseconds; so that there is something to see while it saves

function emptyRecord(): Uint8Array {
  const record = new Uint8Array(MODEL.configSize).fill(0xff);
  record[RECORD.activeProfile] = 0;
  record[RECORD.mode] = CABLE_MODE;
  return record;
}

export interface ExampleNames {
  shooter: string;
  racing: string;
}

/** What the example controller has at the start. */
export function exampleRecord({ shooter, racing }: ExampleNames): Uint8Array {
  const first = changeProfile(emptyRecord(), 1, { name: shooter, buttons: { P1: "A", P2: "B" } });
  return withChecksum(changeProfile(first, 2, { name: racing, buttons: { B: "X", X: "B", P1: "LB", P2: "RB" } }));
}

/** What it had before, from the oldest to the newest. */
export function earlierExampleRecords({ shooter, racing }: ExampleNames): Uint8Array[] {
  const first = changeProfile(emptyRecord(), 1, { name: shooter, buttons: { P1: "L3" } });
  const second = changeProfile(first, 1, { buttons: { P1: "A", P2: "B" } });
  const third = changeProfile(second, 2, { name: racing, buttons: { P1: "LB", P2: "RB" } });
  return [emptyRecord(), withChecksum(first), withChecksum(third)];
}

export class ExampleController implements Controller {
  readonly #events: ControllerEvents;
  readonly #blockTime: number;
  #record: Uint8Array;
  #held: Button | null = null;
  #sticks: Record<Stick, Direction> = { L3: [0, 0], R3: [0, 0] };

  constructor(record: Uint8Array, events: ControllerEvents, blockTime = BLOCK_TIME) {
    this.#record = record;
    this.#events = events;
    this.#blockTime = blockTime;
  }

  async read(): Promise<Uint8Array> {
    return this.#record.slice();
  }

  async readHeader(): Promise<Uint8Array> {
    return this.#record.slice(0, PROTOCOL.chunk);
  }

  async save(record: Uint8Array): Promise<Uint8Array> {
    const blocks = Math.ceil(MODEL.configSize / PROTOCOL.chunk);
    await new Promise((resolve) => setTimeout(resolve, blocks * this.#blockTime));
    this.#record = withChecksum(withHeaderOf(record, this.#record));
    return this.read();
  }

  async vibrate(): Promise<void> {}

  async close(): Promise<void> {}

  // ---------------------------------------------------------------- what somebody does with it
  hold(button: Button): void {
    this.#held = button;
    this.#send();
  }

  move(stick: Stick, direction: Direction): void {
    this.#held = null;                                       // it is moved now, not pressed
    this.#sticks[stick] = direction;
    this.#send();
  }

  letGo(): void {
    this.#held = null;
    this.#sticks = { L3: [0, 0], R3: [0, 0] };
    this.#send();
  }

  /** The small button below the three lights. */
  switchProfile(): void {
    const next = ((this.#record[RECORD.activeProfile] ?? 0) + 1) % MODEL.slotCount;
    this.#record = this.#record.slice();
    this.#record[RECORD.activeProfile] = next;
    this.#record = withChecksum(this.#record);
  }

  #send(): void {
    const { activeProfile, profiles } = decode(this.#record);
    const mapping = profiles.find(({ number }) => number === activeProfile)?.mapping ?? USUAL_MAPPING;
    const key = this.#held && mapping[this.#held];
    const raw = ([x, y]: Direction): Direction => [x * GIP.stickMaximum, y * GIP.stickMaximum];
    const state: InputState = {
      buttons: new Set(key && key in INPUT_BITS ? [key] : []),
      leftTrigger: key === "LT" ? GIP.triggerMaximum : 0,
      rightTrigger: key === "RT" ? GIP.triggerMaximum : 0,
      leftStick: raw(this.#sticks.L3),
      rightStick: raw(this.#sticks.R3),
    };
    this.#events.onInput(state);
  }
}
