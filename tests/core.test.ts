/** `cases.json` holds messages and records together with what they mean. */
import { describe, expect, test } from "vitest";
import { toHex } from "../src/core/bytes";
import {
  changedButtons, changeProfile, decode, isDamaged, sentBy, sourcesOf, strengthRange, withChecksum,
} from "../src/core/config";
import { BUTTONS } from "../src/core/format";
import { decodePacket, encodePacket, GipSession, parseInput } from "../src/core/gip";
import { fraction, percent, pressed, REPORTED_BUTTONS } from "../src/core/live";
import { buildRead } from "../src/core/protocol";
import type { Triggers, Vibration } from "../src/core/vibration";
import { ALL } from "../src/core/vibration";
import cases from "./cases.json";
import { fromHex } from "./hex";

test("asks for every part of the record", () => {
  expect(cases.reads.map(({ offset, length }) => toHex(buildRead(offset, length)))).toEqual(
    cases.reads.map(({ bytes }) => bytes));
});

test("packs and unpacks messages of every length", () => {
  for (const { command, options, sequence, payload, bytes } of cases.packets) {
    expect(toHex(encodePacket(command, options, sequence, fromHex(payload)))).toBe(bytes);
    const packet = { command, options, sequence, payload: fromHex(payload), position: 0 };
    expect(decodePacket(fromHex(bytes))).toEqual(packet);
  }
});

test("starts the controller with the messages that it needs", async () => {
  const sent: string[] = [];
  const session = new GipSession({
    write: async (bytes) => {
      sent.push(toHex(bytes));
      if (sent.length === 1) for (const raw of cases.startUp.received) await session.take(fromHex(raw));
    },
  });
  await session.start();
  expect(sent).toEqual(cases.startUp.sent);
});

test.each(cases.inputs)("understands the input $bytes", (input) => {
  const state = parseInput(fromHex(input.bytes))!;
  expect([...state.buttons].sort()).toEqual(input.buttons);
  expect([...pressed(state)].sort()).toEqual(input.pressed);
  expect([percent(state.leftTrigger), percent(state.rightTrigger)]).toEqual(input.percent);
  expect([fraction(state.leftStick), fraction(state.rightStick)]).toEqual([input.leftStick, input.rightStick]);
});

test("knows which buttons the controller keeps for itself", () => {
  expect(BUTTONS.filter((name) => !REPORTED_BUTTONS.includes(name)).sort()).toEqual(["P1", "P2", "Star", "Xbox"]);
});

test("finds what a button sends, and what sends a key", () => {
  const record = fromHex(cases.records.find(({ name }) => name === "paddles")!.bytes);
  const [paddles, empty] = decode(record).profiles;
  expect([sentBy("P1", paddles!), sentBy("P1", empty!), sentBy("Star", empty!)]).toEqual(["A", "nothing", "Swap"]);
  expect([sourcesOf("A", paddles!), sourcesOf("A", empty!)]).toEqual([["A", "P1"], ["A"]]);
});

test.each(cases.strengths)("reads the strength $value", ({ value, range }) => {
  expect(strengthRange(value)).toEqual(range);
});

describe.each(cases.records)("the record \"$name\"", (record) => {
  const bytes = fromHex(record.bytes);

  test("has the same content", () => {
    const { mode, activeProfile, profiles } = decode(bytes);
    expect({ mode, activeProfile }).toEqual({ mode: record.mode, activeProfile: record.activeProfile });
    expect(profiles).toEqual(record.profiles.map(({ changed: _, ...profile }) => profile));
    expect(profiles.map(({ mapping }) => (mapping ? Object.fromEntries(changedButtons(mapping)) : {}))).toEqual(
      record.profiles.map(({ changed }) => changed));
  });

  test("is damaged or not", () => expect(isDamaged(bytes)).toBe(record.isDamaged));
});

test.each(cases.changes)("changes profile $number of \"$record\"", (change) => {
  const record = fromHex(cases.records.find(({ name }) => name === change.record)!.bytes);
  const { profileName, buttons } = change;
  const changed = changeProfile(record, change.number, { buttons, ...(profileName && { name: profileName }) });
  expect(toHex(changed)).toBe(change.bytes);
  expect(toHex(withChecksum(changed))).toBe(change.saved);
});

test("refuses names that a profile cannot have, and profiles it does not understand", () => {
  const record = (wanted: string) => fromHex(cases.records.find(({ name }) => name === wanted)!.bytes);
  const change = (name: string) => () => changeProfile(record("paddles"), 1, { name, buttons: {} });
  expect(change("seventeen letters")).toThrow("name_too_long");
  expect(change("a\u202eb")).toThrow("name_character");
  expect(change("half \ud83d")).toThrow("name_character");
  expect(() => changeProfile(record("strange"), 2, { buttons: { P1: "A" } })).toThrow("unknown_flag");
});

test.each(cases.vibrations)("vibrates: $name", ({ name, steps }) => {
  let look = 0;
  const triggers = () => cases.pressedTriggers[look++ % cases.pressedTriggers.length] as unknown as Triggers;
  const played = [];
  for (const { strengths, seconds } of ALL[name as Vibration](triggers)) {
    const { leftGrip, rightGrip, leftTrigger, rightTrigger } = strengths;
    played.push([leftGrip, rightGrip, leftTrigger, rightTrigger, seconds]);
    if (played.length === 250) break;
  }
  expect(played.map((step) => step.at(-1))).toEqual(steps.map((step) => step.at(-1)));
  // the cases round 32.5 to 32, so one percent more is no difference
  const differences = played.flatMap((step, index) => step.map((value, place) => value - steps[index]![place]!));
  expect(Math.max(...differences.map(Math.abs))).toBeLessThanOrEqual(1);
});

test("sends the motors their messages", async () => {
  for (const { strengths, bytes } of cases.vibrationMessages) {
    const sent: string[] = [];
    const session = new GipSession({ write: async (raw) => void sent.push(toHex(raw)) });
    const [leftGrip = 0, rightGrip = 0, leftTrigger = 0, rightTrigger = 0] = strengths;
    await session.vibrate({ leftGrip, rightGrip, leftTrigger, rightTrigger });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.slice(6)).toBe(bytes.slice(6));           // all but command, options and sequence
    expect(sent[0]!.slice(0, 4)).toBe(bytes.slice(0, 4));
  }
});
