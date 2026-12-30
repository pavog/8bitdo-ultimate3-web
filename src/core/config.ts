/** The configuration record of a controller as readable profiles, see `docs/PROTOCOL.md`.
 *
 * An Ultimate 3-mode controller has confirmed the places of the buttons, but not those of the other settings. That is why
 * there is no way back from a Profile to bytes: changes are made in the record itself, and every byte that is not part of
 * a change stays as it was. */
import {
  BUTTONS, KEY_CODES, MODEL, MODES, MOTORS, NAME_LENGTH, OPTION_BITS, PROFILE, RECORD, USUAL_MAPPING,
} from "./format";
import { viewOf } from "./bytes";
import { Problem } from "./problem";
import { crc16 } from "./protocol";

export type Button = (typeof BUTTONS)[number];
export type Mapping = Readonly<Record<Button, string>>;
export type Range = readonly [start: number, end: number];

/** One profile. A section is `null` if the profile leaves it at the default of the controller. */
export interface Profile {
  number: number;
  flag: number;
  isUsed: boolean;
  name: string;
  /** What each button sends. */
  mapping: Mapping | null;
  /** Of each of MOTORS, see strengthRange. */
  vibration: readonly number[] | null;
  /** Of the left and the right one. */
  sticks: readonly [Range, Range] | null;
  triggers: readonly [Range, Range] | null;
  /** The names of those that are switched on. */
  options: readonly string[] | null;
}

export interface Configuration {
  /** Every mode of the controller has its own profiles, these belong to this one. */
  mode: string;
  activeProfile: number | null;
  profiles: readonly Profile[];
}

/** Whether the checksum is wrong. A controller that never saved anything has none yet. */
export function isDamaged(record: Uint8Array): boolean {
  if (RECORD.noChecksum.every((byte, index) => record[index] === byte)) return false;
  return viewOf(record).getUint16(0, true) !== crc16(record.subarray(RECORD.checksumSize));
}

export function decode(record: Uint8Array): Configuration {
  if (record.length !== MODEL.configSize) {
    throw new Problem("record_size", { size: record.length, model: MODEL.name, expected: MODEL.configSize });
  }
  const profiles = Array.from({ length: MODEL.slotCount }, (_, index) => {
    const start = MODEL.headerSize + index * MODEL.slotSize;
    return decodeProfile(index + 1, record.subarray(start, start + MODEL.slotSize));
  });
  return { ...decodeHeader(record), profiles };
}

/** The start of a record is enough for this. */
export function decodeHeader(record: Uint8Array): { mode: string; activeProfile: number | null } {
  const mode = record[RECORD.mode] ?? 0;
  const activeProfile = (record[RECORD.activeProfile] ?? 0xff) + 1;
  const knownModes: Record<number, string> = MODES;
  return {
    mode: knownModes[mode] ?? hexadecimal(mode, 2),
    activeProfile: activeProfile <= MODEL.slotCount ? activeProfile : null,
  };
}

function hexadecimal(value: number, digits: number): string {
  return `0x${value.toString(16).padStart(digits, "0")}`;
}

function decodeProfile(number: number, raw: Uint8Array): Profile {
  const view = viewOf(raw);
  const flag = view.getUint32(PROFILE.flag, true);
  /** What `read` makes of the place behind the flag at `offset`, or `null` if the flag says that it is not used. */
  const section = <Content>(offset: number, read: (start: number) => Content): Content | null =>
    view.getUint32(offset, true) === RECORD.enabled ? read(offset + 4) : null;
  return {
    number,
    flag,
    isUsed: flag === RECORD.enabled,
    name: decodeName(raw.subarray(PROFILE.name, PROFILE.name + PROFILE.nameSize)),
    mapping: section(PROFILE.mapping, (start) => decodeMapping(view, start)),
    vibration: section(PROFILE.vibration, (start) => MOTORS.map((_, index) => view.getFloat32(start + 4 * index, true))),
    sticks: section(PROFILE.sticks, (start) => decodeRanges(view, start)),
    triggers: section(PROFILE.triggers, (start) => decodeRanges(view, start)),
    options: section(PROFILE.options, (start) => decodeOptions(view.getUint32(start, true))),
  };
}

function decodeMapping(view: DataView, start: number): Mapping {
  const keys: Record<number, string> = KEY_CODES;
  const entries = BUTTONS.map((button, index) => {
    const code = view.getUint32(start + 4 * index, true);
    return [button, keys[code] ?? hexadecimal(code, 8)];
  });
  return Object.fromEntries(entries) as Mapping;
}

function decodeRanges(view: DataView, start: number): readonly [Range, Range] {
  return [[view.getUint8(start), view.getUint8(start + 1)], [view.getUint8(start + 2), view.getUint8(start + 3)]];
}

function decodeOptions(bits: number): string[] {
  const known = Object.entries(OPTION_BITS);
  const names = known.filter(([, bit]) => bits & bit).map(([name]) => name);
  const unknown = known.reduce((rest, [, bit]) => rest & ~bit, bits) >>> 0;
  return unknown ? [...names, `unknown ${hexadecimal(unknown, 8)}`] : names;
}

// characters that are invisible or change the text around them: control, format, not assigned, other spaces
const NOT_PRINTABLE = /(?<character>[\p{C}\p{Z}])/gu;

/** UTF-16 up to the first 0. */
function decodeName(raw: Uint8Array): string {
  if (raw.every((byte) => byte === 0xff)) return "";
  const text = new TextDecoder("utf-16le", { ignoreBOM: true }).decode(raw).split("\0")[0] ?? "";
  return text.replace(NOT_PRINTABLE, (character) => (character === " " ? " " : "\ufffd"));
}

/** Deleted by 8BitDo's app, or never written. */
export function isEmpty(profile: Profile): boolean {
  return RECORD.unusedFlags.some((flag) => flag === profile.flag);
}

/** What a button sends in this profile. */
export function sentBy(button: Button, profile: Profile): string {
  return profile.mapping?.[button] ?? USUAL_MAPPING[button];
}

/** The buttons that send this key in this profile. */
export function sourcesOf(key: string, profile: Profile): Button[] {
  return BUTTONS.filter((button) => sentBy(button, profile) === key);
}

/** The buttons that send something else than usual, with what they send. */
export function changedButtons(mapping: Mapping): [Button, string][] {
  const changed = BUTTONS.filter((button) => mapping[button] !== USUAL_MAPPING[button]);
  return changed.map((button) => [button, mapping[button]]);
}

/** Weakest and strongest vibration in percent, or `null` if the value makes no sense.
 *
 * Older firmware stores a factor from 0 to 1, newer a whole number that holds the start in percent in its low byte and
 * the end in its high byte. It is unknown which one the 3-mode controller uses. */
export function strengthRange(value: number): Range | null {
  if (value >= 0 && value <= 1) return [0, Math.round(value * 100)];
  if (value > 1 && value <= 0xffff && Number.isInteger(value)) return [value & 0xff, value >> 8];
  return null;
}

export function withChecksum(record: Uint8Array): Uint8Array {
  const complete = record.slice();
  viewOf(complete).setUint16(0, crc16(record.subarray(RECORD.checksumSize)), true);
  return complete;
}

/** The profiles of `record` behind the header of `current`. The controller manages everything in the header itself: the
 * checksum, the active profile and the mode. */
export function withHeaderOf(record: Uint8Array, current: Uint8Array): Uint8Array {
  const joined = record.slice();
  joined.set(current.subarray(0, MODEL.headerSize));
  return joined;
}

export interface Change {
  /** For some buttons, which key they send. All others keep what they have. */
  buttons: Partial<Record<Button, string>>;
  /** Needed for a profile that is empty so far. */
  name?: string;
}

/** `record` with a change in the profile `number`, which is counted from 1. An empty profile is put to use. */
export function changeProfile(record: Uint8Array, number: number, { buttons, name }: Change): Uint8Array {
  const changed = record.slice();
  const start = MODEL.headerSize + (number - 1) * MODEL.slotSize;
  const slot = changed.subarray(start, start + MODEL.slotSize);
  const view = viewOf(slot);
  const profile = decodeProfile(number, slot);
  if (!profile.isUsed && !isEmpty(profile)) {
    throw new Problem("unknown_flag", { number, flag: hexadecimal(profile.flag, 8) });
  }
  if (name) slot.set(encodeName(name), PROFILE.name);
  if (!profile.isUsed) view.setUint32(PROFILE.flag, RECORD.enabled, true);
  // 8BitDo's app writes all buttons of a new profile, too
  if (!profile.isUsed || Object.keys(buttons).length) writeButtons(view, buttons, profile.isUsed);
  return changed;
}

function writeButtons(view: DataView, buttons: Change["buttons"], isUsed: boolean): void {
  const isMapped = isUsed && view.getUint32(PROFILE.mapping, true) === RECORD.enabled;
  view.setUint32(PROFILE.mapping, RECORD.enabled, true);
  BUTTONS.forEach((button, index) => {
    const key = buttons[button] ?? (isMapped ? null : USUAL_MAPPING[button]);
    if (key !== null) view.setUint32(PROFILE.mapping + 4 + 4 * index, codeOf(key), true);
  });
}

function codeOf(key: string): number {
  const entry = Object.entries(KEY_CODES).find(([, name]) => name === key);
  if (!entry) throw new Error(`there is no key "${key}"`);
  return Number(entry[0]);
}

/** Throws a Problem if a profile cannot have this name. */
export function encodeName(name: string): Uint8Array {
  if (name.replace(NOT_PRINTABLE, (character) => (character === " " ? " " : "")) !== name) {
    throw new Problem("name_character", { name: JSON.stringify(name) });
  }
  if (name.length > NAME_LENGTH) {
    throw new Problem("name_too_long", { name, length: name.length, limit: NAME_LENGTH });
  }
  const raw = new Uint8Array(PROFILE.nameSize);
  const view = viewOf(raw);
  for (let index = 0; index < name.length; index++) view.setUint16(2 * index, name.charCodeAt(index), true);
  return raw;
}
