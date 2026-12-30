/** The controller on the cable, through WebUSB. Only Chrome and its relatives offer that, and only on the Mac is the
 * controller free: the drivers of Linux and Windows keep it for themselves. */
import { GIP, MODEL } from "../core/format";
import type { Cable, Controller, ControllerEvents } from "../core/controller";
import { CableController } from "../core/controller";
import type { GipSession } from "../core/gip";
import { describeError, Problem } from "../core/problem";

const CONFIGURATION = 1;
const INTERFACE = 0;                 // of an Xbox controller: ff/47/d0
const ENDPOINT = 1;                  // in both directions
const SETTLING_TIME = 150;           // milliseconds that macOS needs to create the interfaces
const ATTEMPTS = 6;                  // setting the configuration was seen to fail once and to work seconds later
const PAUSE = 400;                   // milliseconds between two attempts
const HANDSHAKES = 3;                // right after it was plugged in, a controller was seen to ignore the first one

const FILTER = { vendorId: MODEL.vendorId, productId: MODEL.productId };

export function isSupported(): boolean {
  return "usb" in navigator;
}

export function isController(device: USBDevice): boolean {
  return device.vendorId === FILTER.vendorId && device.productId === FILTER.productId;
}

/** Lets the user choose a controller, or returns `null` if they chose none. Only works right after a click. */
export async function chooseDevice(): Promise<USBDevice | null> {
  try {
    return await navigator.usb.requestDevice({ filters: [FILTER] });
  } catch (error) {
    if (error instanceof DOMException && error.name === "NotFoundError") return null;
    throw error;
  }
}

/** A connected controller that the user chose on an earlier visit. */
export async function findKnownDevice(): Promise<USBDevice | null> {
  return (await navigator.usb.getDevices()).find(isController) ?? null;
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function persist(work: () => Promise<void>): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      if (attempt === ATTEMPTS || isGone(error)) throw error;
      await pause(PAUSE);
    }
  }
}

function isGone(error: unknown): boolean {
  return error instanceof DOMException && error.name === "NotFoundError";
}

type UsbProblem = "usb_failed" | "usb_busy" | "usb_lost" | "usb_taken_by_system";

function explain(error: unknown, code: UsbProblem): Problem {
  if (error instanceof Problem) return error;
  const reason = error instanceof Error ? error.message.replace(/\.$/, "") : String(error);
  return new Problem(isGone(error) ? "usb_lost" : code, { name: MODEL.name, reason }, describeError(error), error);
}

/** Everywhere but on the Mac, it is the driver of the system that has the controller. */
function explainRefusal(error: unknown, code: UsbProblem): Problem {
  return explain(error, navigator.userAgent.includes("Macintosh") ? code : "usb_taken_by_system");
}

export class UsbCable implements Cable {
  readonly #device: USBDevice;
  #isOpen = true;

  private constructor(device: USBDevice) {
    this.#device = device;
  }

  static async open(device: USBDevice): Promise<UsbCable> {
    try {
      await persist(async () => {
        if (!device.opened) await device.open();
        if (device.configuration) return;
        await device.selectConfiguration(CONFIGURATION);
        await pause(SETTLING_TIME);
      });
    } catch (error) {
      await UsbCable.#release(device);
      throw explainRefusal(error, "usb_failed");
    }
    try {
      await persist(() => device.claimInterface(INTERFACE));
    } catch (error) {
      await UsbCable.#release(device);
      throw explainRefusal(error, "usb_busy");
    }
    return new UsbCable(device);
  }

  static async #release(device: USBDevice): Promise<void> {
    await device.close().catch(() => {});                    // unplugged: nothing left to close
  }

  start(session: GipSession, onLost: (problem: Problem) => void): void {
    void this.#listen(session).catch((error: unknown) => {
      if (!this.#isOpen) return;                             // closed on purpose
      this.#isOpen = false;
      const problem = explain(error, "usb_lost");
      session.fail(problem);
      onLost(problem);
    });
  }

  async #listen(session: GipSession): Promise<void> {
    while (this.#isOpen) {
      const { data, status } = await this.#device.transferIn(ENDPOINT, GIP.packetSize);
      if (status !== "ok") throw new Error(`the transfer ended with "${status}"`);
      if (data) await session.take(new Uint8Array(data.buffer, data.byteOffset, data.byteLength));
    }
  }

  async write(bytes: Uint8Array): Promise<void> {
    try {
      await this.#device.transferOut(ENDPOINT, new Uint8Array(bytes));
    } catch (error) {
      throw explain(error, "usb_lost");
    }
  }

  async close(): Promise<void> {
    this.#isOpen = false;
    await UsbCable.#release(this.#device);
  }
}

export async function openController(device: USBDevice, events: ControllerEvents): Promise<Controller> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await CableController.open(await UsbCable.open(device), events);
    } catch (error) {
      const isSilent = error instanceof Problem && error.code === "usb_silent";
      if (!isSilent || attempt === HANDSHAKES) throw error;
      await pause(PAUSE);
    }
  }
}
