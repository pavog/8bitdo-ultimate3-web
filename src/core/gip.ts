/** GIP, the protocol of Xbox controllers on USB: packets, fragments, acknowledgements, the start-up.
 *
 *     packet: command | options | sequence | length (varint) | total or offset (varint, fragments only) | payload
 *
 * Microsoft documents it as [MS-GIPUSB]. On macOS nothing speaks it, so this module does. */
import { GIP, INPUT_BITS } from "./format";
import { viewOf } from "./bytes";
import { Problem } from "./problem";

const ANNOUNCE_TIMEOUT = 600;        // milliseconds; a controller somebody already talked to announces nothing
const IDENTIFY_TIMEOUT = 2000;
const LONGEST_VARINT = 4;

export interface Packet {
  command: number;
  options: number;
  sequence: number;
  payload: Uint8Array;
  /** First fragment: size of the whole message. Later fragments: where this one belongs. */
  position: number;
}

export interface InputState {
  /** Without the triggers, see `pressed` in live.ts. */
  buttons: ReadonlySet<string>;
  leftTrigger: number;
  rightTrigger: number;
  leftStick: readonly [x: number, y: number];
  rightStick: readonly [x: number, y: number];
}

/** How strongly every motor runs, in percent. */
export interface Strengths {
  leftGrip: number;
  rightGrip: number;
  leftTrigger: number;
  rightTrigger: number;
}

/** What a session needs from the connection below it. */
export interface Link {
  write(bytes: Uint8Array): Promise<void>;
}

function encodeVarint(value: number): number[] {
  const encoded = [];
  for (; value > 0x7f; value >>= 7) encoded.push((value & 0x7f) | 0x80);
  return [...encoded, value];
}

function decodeVarint(data: Uint8Array, start: number): { value: number; end: number } | null {
  let value = 0;
  for (let count = 0; count < LONGEST_VARINT; count++) {
    const byte = data[start + count];
    if (byte === undefined) return null;
    value |= (byte & 0x7f) << (7 * count);
    if (!(byte & 0x80)) return { value, end: start + count + 1 };
  }
  return null;
}

export function encodePacket(command: number, options: number, sequence: number, payload: ArrayLike<number>) {
  const header = [command, options, sequence, ...encodeVarint(payload.length)];
  const packet = new Uint8Array(header.length + payload.length);
  packet.set(header);
  packet.set(payload, header.length);
  return packet;
}

/** The packet in one USB transfer, or `null` for a transfer that is not a whole packet. */
export function decodePacket(raw: Uint8Array): Packet | null {
  const [command, options, sequence] = raw;
  if (command === undefined || options === undefined || sequence === undefined) return null;
  const length = decodeVarint(raw, 3);
  if (!length) return null;
  const position = options & GIP.fragment ? decodeVarint(raw, length.end) : { value: 0, end: length.end };
  if (!position) return null;
  const payload = raw.slice(position.end, position.end + length.value);
  if (payload.length !== length.value) return null;
  return { command, options, sequence, payload, position: position.value };
}

export function buildAcknowledge(packet: Packet, received: number, remaining: number): Uint8Array {
  const client = packet.options & GIP.clientMask;
  const payload = new Uint8Array(9);
  const view = viewOf(payload);
  view.setUint8(1, packet.command);
  view.setUint8(2, client | GIP.system);
  view.setUint16(3, received, true);
  view.setUint16(7, remaining, true);
  return encodePacket(GIP.acknowledge, GIP.system | client, packet.sequence, payload);
}

/** What an input message says, or `null` if it is too short. */
export function parseInput(payload: Uint8Array): InputState | null {
  if (payload.length < GIP.inputSize) return null;
  const view = viewOf(payload);
  const bits = view.getUint16(0, true);
  return {
    buttons: new Set(Object.entries(INPUT_BITS).filter(([, bit]) => bits & bit).map(([name]) => name)),
    leftTrigger: view.getUint16(2, true),
    rightTrigger: view.getUint16(4, true),
    leftStick: [view.getInt16(6, true), view.getInt16(8, true)],
    rightStick: [view.getInt16(10, true), view.getInt16(12, true)],
  };
}

/** Joins the fragments of long messages. An empty fragment ends a message. */
class Reassembler {
  readonly #messages = new Map<string, Uint8Array>();

  add(packet: Packet): { acknowledge?: Uint8Array; message?: Packet } {
    const key = `${packet.command}/${packet.options & GIP.clientMask}`;
    const isFirst = Boolean(packet.options & GIP.firstFragment);
    if (isFirst) this.#messages.set(key, new Uint8Array(packet.position));
    const start = isFirst ? 0 : packet.position;
    const end = start + packet.payload.length;
    const message = this.#messages.get(key);
    if (!message || end > message.length) {
      this.#messages.delete(key);
      return {};
    }
    if (!packet.payload.length) {
      this.#messages.delete(key);
      const options = packet.options & ~(GIP.fragment | GIP.firstFragment);
      return { message: { ...packet, options, payload: message, position: 0 } };
    }
    message.set(packet.payload, start);
    const needsAnswer = packet.options & GIP.wantsAcknowledge || end === message.length;
    return needsAnswer ? { acknowledge: buildAcknowledge(packet, end, message.length - end) } : {};
  }
}

interface Waiting {
  fits: (packet: Packet) => boolean;
  resolve: (payload: Uint8Array | null) => void;
  reject: (problem: Problem) => void;
}

/** Whoever reads from the link passes every packet to `take`, and `fail` when the link is gone. */
export class GipSession {
  readonly #link: Link;
  readonly #sequences = new Map<number, number>();
  readonly #fragments = new Reassembler();
  #waiting: Waiting[] = [];
  #problem: Problem | null = null;
  /** Called with every input message. */
  onInput: (state: InputState) => void = () => {};

  constructor(link: Link) {
    this.#link = link;
  }

  async take(raw: Uint8Array): Promise<void> {
    let packet = decodePacket(raw);
    if (!packet) return;
    if (packet.options & GIP.fragment) {
      const { acknowledge, message } = this.#fragments.add(packet);
      if (acknowledge) await this.#link.write(acknowledge);
      if (!message) return;
      packet = message;
    } else if (packet.options & GIP.wantsAcknowledge) {
      await this.#link.write(buildAcknowledge(packet, packet.payload.length, 0));
    }
    this.#deliver(packet);
  }

  #deliver(packet: Packet): void {
    const input = packet.command === GIP.input ? parseInput(packet.payload) : null;
    if (input) this.onInput(input);
    const waiting = this.#waiting.find(({ fits }) => fits(packet));
    waiting?.resolve(packet.payload);
  }

  /** The connection is gone: everybody who waits for an answer gets this problem. */
  fail(problem: Problem): void {
    this.#problem = problem;
    for (const { reject } of [...this.#waiting]) reject(problem);
  }

  send(command: number, payload: ArrayLike<number> = [], options = 0): Promise<void> {
    const sequence = ((this.#sequences.get(command) ?? 0) % 0xff) + 1;       // counted per command, 0 is not allowed
    this.#sequences.set(command, sequence);
    return this.#link.write(encodePacket(command, options, sequence, payload));
  }

  /** The payload of the next message with this command that `fits`, or `null` after so many milliseconds. */
  waitFor(command: number, timeout: number, fits: (payload: Uint8Array) => boolean = () => true) {
    return new Promise<Uint8Array | null>((resolve, reject) => {
      if (this.#problem) {
        reject(this.#problem);
        return;
      }
      const settle = <Result>(finish: (result: Result) => void) => (result: Result) => {
        clearTimeout(timer);
        this.#waiting = this.#waiting.filter((other) => other !== waiting);
        finish(result);
      };
      const waiting: Waiting = {
        fits: (packet) => packet.command === command && fits(packet.payload),
        resolve: settle(resolve),
        reject: settle(reject),
      };
      const timer = setTimeout(() => waiting.resolve(null), timeout);
      this.#waiting.push(waiting);
    });
  }

  /** Ask the controller who it is and switch it on, as a console does. Until the last message, the 3-mode controller
   * reports its buttons, but neither its triggers nor its sticks. */
  async start(): Promise<void> {
    await this.waitFor(GIP.announce, ANNOUNCE_TIMEOUT);
    const identified = this.waitFor(GIP.identify, IDENTIFY_TIMEOUT);
    await Promise.all([identified, this.send(GIP.identify, [], GIP.system)]);
    if (!(await identified)) throw new Problem("usb_silent", {}, "no answer to the GIP identify request");
    await this.send(GIP.power, GIP.powerOn, GIP.system);
    await this.send(GIP.led, GIP.ledOn, GIP.system);
    await this.send(GIP.authenticate, GIP.authenticated, GIP.system);
  }

  /** Run the motors until the next call, with the usual message for Xbox controllers. Nothing answers it. If there is no
   * next call, they stop after 2.5 seconds. */
  vibrate({ leftGrip, rightGrip, leftTrigger, rightTrigger }: Strengths): Promise<void> {
    const noPause = 0, noRepetition = 0;
    return this.send(GIP.vibrate, [
      0, GIP.allMotors, leftTrigger, rightTrigger, leftGrip, rightGrip, GIP.longestVibration, noPause, noRepetition,
    ]);
  }

  /** The payload of the answer to a configuration request, or `null`. */
  async ask(request: Uint8Array, timeout: number, fits: (payload: Uint8Array) => boolean) {
    const padded = new Uint8Array(GIP.requestSize);
    padded.set(request);
    const answered = this.waitFor(GIP.vendorReply, timeout, fits);
    const [payload] = await Promise.all([answered, this.send(GIP.vendorRequest, padded)]);
    return payload;
  }
}
