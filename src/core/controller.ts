/** An open controller, no matter whether it is a real one or the one of the example. */
import { COMMANDS, MODEL, PROTOCOL } from "./format";
import { areEqual } from "./bytes";
import type { InputState, Strengths } from "./gip";
import { GipSession } from "./gip";
import { note } from "./journal";
import { asProblem, Problem } from "./problem";
import type { Command, Reply } from "./protocol";
import { buildRead, buildReports, buildSave, buildWrite, parseReply } from "./protocol";

const ATTEMPTS = 3;
const ANSWER_TIMEOUT = 600;          // milliseconds
const WRITE_TIMEOUT = 3000;          // sibling models take that long to save

export interface ControllerEvents {
  onInput: (state: InputState) => void;
  /** The connection broke, nothing works from now on. Not called after `close`. */
  onLost: (problem: Problem) => void;
}

export interface Controller {
  /** The whole configuration record. */
  read(): Promise<Uint8Array>;
  /** Only its first bytes, enough for the mode and the active profile. */
  readHeader(): Promise<Uint8Array>;
  /** Replaces all profiles and returns the record that the controller has then. If it fails, only reading the
   * controller tells what is on it. */
  save(record: Uint8Array): Promise<Uint8Array>;
  /** Runs the motors until the next call. */
  vibrate(strengths: Strengths): Promise<void>;
  close(): Promise<void>;
}

/** What a controller on the cable needs from the connection below it. */
export interface Cable {
  /** From now on, everything that arrives goes to the session. */
  start(session: GipSession, onLost: (problem: Problem) => void): void;
  write(bytes: Uint8Array): Promise<void>;
  close(): Promise<void>;
}

/** A real controller. */
export class CableController implements Controller {
  readonly #cable: Cable;
  readonly #session: GipSession;
  /** The last request. The next one waits for it, because the controller answers one after the other. */
  #previous: Promise<unknown> = Promise.resolve();

  private constructor(cable: Cable, session: GipSession) {
    this.#cable = cable;
    this.#session = session;
  }

  static async open(cable: Cable, { onInput, onLost }: ControllerEvents): Promise<CableController> {
    const session = new GipSession(cable);
    session.onInput = onInput;
    cable.start(session, onLost);
    try {
      await session.start();
    } catch (error) {
      await cable.close();
      throw error;
    }
    return new CableController(cable, session);
  }

  /** Reads twice: a backup must not contain a transfer error. */
  read(): Promise<Uint8Array> {
    return this.#inTurn(() => this.#readTwice());
  }

  readHeader(): Promise<Uint8Array> {
    return this.#inTurn(() => this.#readBytes(PROTOCOL.chunk));
  }

  /** In the order that a real controller has confirmed. Nothing is written twice: if an answer is missing, it ends
   * there, and without the order to save unless every block was confirmed. */
  save(record: Uint8Array): Promise<Uint8Array> {
    return this.#inTurn(async () => {
      try {
        await this.#ask("reports", buildReports(false));
        await this.#write(record);
      } finally {
        await this.#ask("reports", buildReports(true)).catch((error: unknown) => {
          note(`the input reports are still off: ${asProblem(error).message}`);
        });
      }
      return this.#readTwice();
    });
  }

  vibrate(strengths: Strengths): Promise<void> {
    return this.#session.vibrate(strengths);
  }

  close(): Promise<void> {
    return this.#cable.close();
  }

  #inTurn<Result>(work: () => Promise<Result>): Promise<Result> {
    const result = this.#previous.then(work);
    this.#previous = result.catch(() => {});
    return result;
  }

  async #write(record: Uint8Array): Promise<void> {
    const blocks = Math.ceil(record.length / PROTOCOL.chunk);
    for (let block = 0; block < blocks; block++) {
      const offset = block * PROTOCOL.chunk;
      const data = record.subarray(offset, offset + PROTOCOL.chunk);
      const reply = await this.#askOnce("write", buildWrite(offset, data), WRITE_TIMEOUT, offset);
      if (reply?.length === data.length) continue;
      const answer = reply ? `it took ${reply.length} bytes` : `no answer in ${WRITE_TIMEOUT} ms`;
      const values = { model: MODEL.name, block: block + 1, blocks };
      throw new Problem("block_unconfirmed", values, `offset ${offset}: ${answer}`);
    }
    if (await this.#askOnce("save", buildSave(), WRITE_TIMEOUT)) return;
    throw new Problem("save_unconfirmed", { model: MODEL.name }, `no answer in ${WRITE_TIMEOUT} ms`);
  }

  async #readTwice(): Promise<Uint8Array> {
    const first = await this.#readBytes(MODEL.configSize);
    const second = await this.#readBytes(MODEL.configSize);
    if (!areEqual(first, second)) throw new Problem("changing_answers", { model: MODEL.name });
    return first;
  }

  async #readBytes(size: number): Promise<Uint8Array> {
    const bytes = new Uint8Array(size);
    for (let offset = 0; offset < size; offset += PROTOCOL.chunk) {
      bytes.set(await this.#readBlock(offset, Math.min(PROTOCOL.chunk, size - offset)), offset);
    }
    return bytes;
  }

  async #readBlock(offset: number, length: number): Promise<Uint8Array> {
    const reply = await this.#ask("read", buildRead(offset, length), offset);
    if (reply.length !== length || reply.data.length !== length) {
      const values = { model: MODEL.name, received: reply.data.length, expected: length };
      throw new Problem("short_answer", values, `offset ${offset}`);
    }
    return reply.data;
  }

  /** Repeats the request until it is answered. Only for commands that may arrive more than once. */
  async #ask(command: "read" | "reports", request: Uint8Array, offset = 0): Promise<Reply> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const reply = await this.#askOnce(command, request, ANSWER_TIMEOUT, offset);
      if (reply) return reply;
    }
    throw new Problem("no_answer", { model: MODEL.name }, `${command} at offset ${offset}, ${ATTEMPTS} attempts`);
  }

  /** `null` if there is no answer in time. Late answers to an earlier request are skipped. */
  async #askOnce(command: Command, request: Uint8Array, timeout: number, offset = 0): Promise<Reply | null> {
    const fits = (payload: Uint8Array) => {
      const reply = parseReply(payload);
      return reply?.command === COMMANDS[command] && reply.offset === offset;
    };
    const payload = await this.#session.ask(request, timeout, fits);
    return payload && parseReply(payload);
  }
}
