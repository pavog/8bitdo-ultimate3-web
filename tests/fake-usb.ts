/** A simulated controller behind `navigator.usb`, which answers the way the real one was seen to.
 *
 * Playwright sends this function to the browser as text. That is why it must not use anything from outside. */
export interface FakeUsb {
  /** What the controller answers with. */
  record: Uint8Array;
  /** What it still has after it was switched off. */
  saved: Uint8Array;
  /** Payloads of the messages for the motors. */
  vibrations: number[][];
  /** Everything that it was asked to do with its configuration, in hexadecimal digits. */
  requests: string[];
  /** Whether the user picks the controller in the list of the browser. */
  picksController: boolean;
  /** How often opening it still fails, as it was seen right after plugging it in. */
  failingOpenings: number;
  /** How often claiming the interface still fails, because somebody else has it. */
  failingClaims: number;
  failingConfigurations: number;
  /** Swallow the answers to so many requests. */
  lostAnswers: number;
  /** Cut off so many answers. */
  shortAnswers: number;
  /** Swallow the answer to this request. */
  unanswered: Request | null;
  /** Lose the connection instead of doing what this request says. */
  unplugsAt: Request | null;
  /** Confirms everything that is written and keeps what it had. */
  ignoresWrites: boolean;
  /** Ignore so many handshakes. */
  ignoredHandshakes: number;
  press(bits: number, leftTrigger?: number, rightTrigger?: number, sticks?: number[]): void;
  unplug(): void;
  plugIn(): void;
}

export interface Request {
  command: number;
  offset: number;
}

export interface FakeOptions {
  record: string;                    // hexadecimal
  isKnown?: boolean;                 // the user chose it on an earlier visit
  isPluggedIn?: boolean;
}

export function installFakeUsb({ record, isKnown = false, isPluggedIn = true }: FakeOptions): FakeUsb {
  const IDENTIFY = 4, AUTHENTICATE = 6, ACKNOWLEDGE = 1, POWER = 5, LED = 0x0a, VIBRATE = 9;
  const REPLY = 0x12, REQUEST = 0x13, INPUT = 0x20;
  const WRITE = 1, READ = 2, SAVE = 6, REPORTS = 7;
  const bytesOf = (text: string) => Uint8Array.from(text.match(/../g) ?? [], (pair) => parseInt(pair, 16));
  const textOf = (bytes: Uint8Array) => Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  const state = { isPluggedIn, isKnown, isClaimed: false, isStarted: false, reportsAreOn: true };
  const incoming: Uint8Array[] = [];
  let waiting: { resolve: (raw: Uint8Array) => void; reject: (error: unknown) => void } | null = null;
  const listeners: Record<string, Set<(event: unknown) => void>> = { connect: new Set(), disconnect: new Set() };

  function deliver(raw: Uint8Array): void {
    if (!waiting) {
      incoming.push(raw);
      return;
    }
    const { resolve } = waiting;
    waiting = null;
    resolve(raw);
  }

  function packet(command: number, options: number, payload: ArrayLike<number>): Uint8Array {
    return Uint8Array.from([command, options, 1, payload.length, ...Array.from(payload)]);
  }

  function identify(): void {
    if (fake.ignoredHandshakes > 0) {
      fake.ignoredHandshakes--;
      return;
    }
    const identification = Uint8Array.from({ length: 100 }, (_, index) => index);
    deliver(Uint8Array.from([IDENTIFY, 0xf0, 2, 58, 100, ...identification.subarray(0, 58)]));
    deliver(Uint8Array.from([IDENTIFY, 0xa0, 2, 42, 58, ...identification.subarray(58)]));
    deliver(Uint8Array.from([IDENTIFY, 0xa0, 2, 0, 100]));
  }

  function checksum(bytes: Uint8Array): number {
    let crc = 0xffff;
    for (const byte of bytes) {
      crc ^= byte;
      for (let bit = 0; bit < 8; bit++) crc = crc & 1 ? (crc >> 1) ^ 0x8408 : crc >> 1;
    }
    return crc;
  }

  /** The real one keeps its active profile and its mode, and sets the checksum itself. */
  function save(): void {
    const record = fake.record.slice();
    record.set(fake.saved.subarray(2, 4), 2);
    new DataView(record.buffer).setUint16(0, checksum(record.subarray(2)), true);
    fake.record = record;
    fake.saved = record.slice();
  }

  function answer(payload: Uint8Array): void {
    const view = new DataView(payload.buffer, payload.byteOffset);
    const command = view.getUint16(1, true), length = view.getUint16(5, true), offset = view.getUint32(13, true);
    const is = (request: Request | null) => request?.command === command && request.offset === offset;
    if (is(fake.unplugsAt)) {
      fake.unplug();
      throw gone();
    }
    fake.requests.push(textOf(payload));
    let data = new Uint8Array(0);
    if (command === READ) data = fake.record.slice(offset, offset + length);
    else if (command === WRITE && !fake.ignoresWrites) fake.record.set(payload.subarray(17, 17 + length), offset);
    else if (command === SAVE && !fake.ignoresWrites) save();
    else if (command === REPORTS) state.reportsAreOn = view.getUint16(3, true) === 1;
    else if (![WRITE, SAVE].includes(command)) throw new Error(`the page sent the unknown command ${command}`);
    if (is(fake.unanswered)) return;
    if (fake.lostAnswers > 0) {
      fake.lostAnswers--;
      return;
    }
    if (command === READ && fake.shortAnswers > 0) {
      fake.shortAnswers--;
      data = data.slice(0, -5);
    }
    const reply = new Uint8Array(16 + data.length);
    const head = new DataView(reply.buffer);
    head.setUint16(0, 4, true);
    head.setUint16(2, command, true);
    head.setUint16(4, command === WRITE ? length : data.length, true);
    head.setUint32(12, offset, true);
    reply.set(data, 16);
    deliver(packet(REPLY, 0, reply));
  }

  const gone = () => new DOMException("The device was disconnected.", "NotFoundError");
  const device = {
    vendorId: 0x2dc8,
    productId: 0x201b,
    opened: false,
    configuration: null as null | { configurationValue: number },
    async open() {
      if (!state.isPluggedIn) throw gone();
      if (fake.failingOpenings > 0) {
        fake.failingOpenings--;
        throw new DOMException("Failed to open the device.", "NetworkError");
      }
      device.opened = true;
    },
    async close() {
      device.opened = state.isClaimed = false;
      incoming.length = 0;
      waiting?.reject(new DOMException("The transfer was cancelled.", "AbortError"));
      waiting = null;
    },
    async selectConfiguration(configurationValue: number) {
      if (fake.failingConfigurations > 0) {
        fake.failingConfigurations--;
        throw new DOMException("Unable to set device configuration.", "NetworkError");
      }
      device.configuration = { configurationValue };
    },
    async claimInterface() {
      if (fake.failingClaims > 0) {
        fake.failingClaims--;
        throw new DOMException("Unable to claim interface.", "NetworkError");
      }
      state.isClaimed = true;
    },
    async transferIn() {
      if (!state.isPluggedIn) throw gone();
      if (!state.isClaimed) throw new DOMException("The interface is not claimed.", "InvalidStateError");
      const raw = incoming.shift() ?? await new Promise<Uint8Array>((resolve, reject) => {
        waiting = { resolve, reject };
      });
      return { status: "ok", data: new DataView(raw.buffer, raw.byteOffset, raw.byteLength) };
    },
    async transferOut(_: number, raw: Uint8Array) {
      if (!state.isPluggedIn) throw gone();
      const [command = 0] = raw, payload = raw.slice(4);
      if (raw.length > 64) throw new Error(`a packet of ${raw.length} bytes`);
      if (command === IDENTIFY) identify();
      else if (command === AUTHENTICATE) state.isStarted = true;
      else if (command === VIBRATE) fake.vibrations.push(Array.from(payload));
      else if (command === REQUEST) answer(payload);
      else if (![ACKNOWLEDGE, POWER, LED].includes(command)) throw new Error(`the unknown command ${command}`);
      return { status: "ok", bytesWritten: raw.length };
    },
  };

  const fake: FakeUsb = {
    record: bytesOf(record),
    saved: bytesOf(record),
    vibrations: [],
    requests: [],
    picksController: true,
    failingOpenings: 0,
    failingClaims: 0,
    failingConfigurations: 0,
    lostAnswers: 0,
    shortAnswers: 0,
    unanswered: null,
    unplugsAt: null,
    ignoresWrites: false,
    ignoredHandshakes: 0,
    press(bits, leftTrigger = 0, rightTrigger = 0, sticks = [0, 0, 0, 0]) {
      if (!state.reportsAreOn) return;
      const payload = new DataView(new ArrayBuffer(32));
      const triggers = state.isStarted ? [leftTrigger, rightTrigger] : [0, 0];     // like the real one
      [bits, ...triggers].forEach((value, index) => payload.setUint16(2 * index, value, true));
      sticks.forEach((value, index) => payload.setInt16(6 + 2 * index, value, true));
      deliver(packet(INPUT, 0, new Uint8Array(payload.buffer)));
    },
    unplug() {
      state.isPluggedIn = state.isClaimed = state.isStarted = device.opened = false;
      device.configuration = null;
      incoming.length = 0;
      waiting?.reject(gone());
      waiting = null;
      for (const listener of listeners["disconnect"]!) listener({ device });
    },
    plugIn() {
      state.isPluggedIn = state.reportsAreOn = true;
      fake.record = fake.saved.slice();
      for (const listener of state.isKnown ? listeners["connect"]! : []) listener({ device });
    },
  };

  const usb = {
    async requestDevice() {
      if (!fake.picksController || !state.isPluggedIn) throw new DOMException("No device selected.", "NotFoundError");
      state.isKnown = true;
      return device;
    },
    getDevices: async () => (state.isKnown && state.isPluggedIn ? [device] : []),
    addEventListener: (name: string, listener: (event: unknown) => void) => listeners[name]!.add(listener),
    removeEventListener: (name: string, listener: (event: unknown) => void) => listeners[name]!.delete(listener),
  };
  Object.defineProperty(navigator, "usb", { value: usb, configurable: true });
  Object.assign(globalThis, { fakeUsb: fake });
  return fake;
}
