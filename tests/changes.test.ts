/** What was changed, and what came of saving it. */
import { expect, test } from "vitest";
import {
  differentButtons, differentProfiles, hasSameProfiles, isSameProfile, missingKeys, withChanges,
} from "../src/core/changes";
import { changeProfile, decode, withChecksum } from "../src/core/config";
import { MODEL, PROFILE, RECORD } from "../src/core/format";
import { checkSaved, codeForFailure } from "../src/core/saving";
import cases from "./cases.json";
import { fromHex } from "./hex";

/** Profile 1 has P1 = A and P2 = B, the other two are empty. */
const paddles = fromHex(cases.records.find(({ name }) => name === "paddles")!.bytes);
const profileOf = (record: Uint8Array, number: number) => decode(record).profiles[number - 1]!;

function withByte(record: Uint8Array, offset: number, value: number): Uint8Array {
  const changed = record.slice();
  changed[offset] = value;
  return changed;
}

test("applies the changes of several profiles, and leaves the record itself alone", () => {
  const before = paddles.slice();
  const changed = withChanges(paddles, { 1: { buttons: { P1: "Y" } }, 3: { buttons: { A: "B" }, name: "New" } });
  expect(profileOf(changed, 1).mapping).toMatchObject({ P1: "Y", P2: "B" });
  expect(profileOf(changed, 2).isUsed).toBe(false);
  expect(profileOf(changed, 3)).toMatchObject({ isUsed: true, name: "New", mapping: { A: "B" } });
  expect(paddles).toEqual(before);
  expect(withChanges(paddles, {})).toEqual(paddles);
});

test("finds the profiles that are different", () => {
  const changed = withChanges(paddles, { 1: { buttons: { P1: "Y" } }, 3: { buttons: {}, name: "New" } });
  expect(differentProfiles(paddles, changed)).toEqual([1, 3]);
  expect(isSameProfile(profileOf(paddles, 2), profileOf(changed, 2))).toBe(true);
  expect(hasSameProfiles(paddles, changed)).toBe(false);
});

test("sees no difference in bytes that mean nothing", () => {
  const behindTheName = MODEL.headerSize + PROFILE.name + PROFILE.nameSize - 1;
  expect(hasSameProfiles(paddles, withByte(paddles, behindTheName, 0x7f))).toBe(true);
  expect(hasSameProfiles(paddles, withByte(paddles, RECORD.activeProfile, 2))).toBe(true);
});

test("finds the buttons that send something else, no matter whether a profile is in use", () => {
  const changed = changeProfile(paddles, 1, { buttons: { P1: "nothing", B: "X" } });
  expect(differentButtons(profileOf(paddles, 1), profileOf(changed, 1))).toEqual(["B", "P1"]);
  expect(differentButtons(profileOf(paddles, 1), profileOf(paddles, 2))).toEqual(["P1", "P2"]);
});

test("misses an important key only if no button sends it", () => {
  const swapped = changeProfile(paddles, 1, { buttons: { A: "X", B: "Y", Menu: "View", L3: "Menu" } });
  expect(missingKeys(profileOf(swapped, 1))).toEqual([]);         // P1 and P2 still send A and B
  const without = changeProfile(swapped, 1, { buttons: { P1: "nothing", Xbox: "Y" } });
  expect(missingKeys(profileOf(without, 1))).toEqual(["A", "Xbox"]);
});

test("accepts only what was sent, apart from the header", () => {
  const wanted = changeProfile(paddles, 1, { buttons: { P1: "Y" } });
  const saved = withChecksum(withByte(wanted, RECORD.activeProfile, 2));
  expect(() => checkSaved(wanted, saved)).not.toThrow();
  const other = withChecksum(withByte(saved, saved.length - 1, saved.at(-1)! ^ 1));
  expect(() => checkSaved(wanted, other)).toThrow("saved_differently");
});

test("says what a failed attempt has left", () => {
  const before = paddles;
  const partly = changeProfile(before, 1, { buttons: { P1: "Y" } });
  const wanted = changeProfile(partly, 3, { buttons: {}, name: "New" });
  const codeFor = (now: Uint8Array | null) => codeForFailure({ before, wanted }, now);
  expect(codeFor(null)).toBe("not_written_unknown");
  expect(codeFor(before)).toBe("not_written_unchanged");
  expect(codeFor(partly)).toBe("not_written_partly");
  expect(codeFor(wanted)).toBe("not_written_arrived");
});
