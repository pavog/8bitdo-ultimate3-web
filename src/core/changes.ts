/** Changes that are not saved yet, and how profiles differ from each other. */
import type { Button, Change, Profile } from "./config";
import { changeProfile, decode, sentBy, sourcesOf } from "./config";
import { BUTTONS } from "./format";

/** By the number of the profile that they belong to. */
export type Changes = Readonly<Record<number, Change>>;

/** Without these, many games cannot be used. */
const IMPORTANT_KEYS = ["A", "B", "Menu", "Xbox"];

export function withChanges(record: Uint8Array, changes: Changes): Uint8Array {
  const numbers = Object.keys(changes).map(Number);
  const apply = (changed: Uint8Array, number: number) =>
    changeProfile(changed, number, changes[number] ?? { buttons: {} });
  return numbers.reduce(apply, record);
}

/** Compares what the profiles mean. Some bytes in them are changed by the controller itself, some time after saving. */
export function isSameProfile(one: Profile, other: Profile): boolean {
  return JSON.stringify(one) === JSON.stringify(other);
}

/** The numbers of the profiles that are not the same in both records. */
export function differentProfiles(before: Uint8Array, after: Uint8Array): number[] {
  const [old, now] = [decode(before).profiles, decode(after).profiles];
  const isSame = (profile: Profile, index: number) => {
    const other = old[index];
    return other !== undefined && isSameProfile(profile, other);
  };
  return now.filter((profile, index) => !isSame(profile, index)).map(({ number }) => number);
}

export function hasSameProfiles(one: Uint8Array, other: Uint8Array): boolean {
  return differentProfiles(one, other).length === 0;
}

/** The buttons that do not send the same in both profiles. */
export function differentButtons(one: Profile, other: Profile): Button[] {
  return BUTTONS.filter((button) => sentBy(button, one) !== sentBy(button, other));
}

/** The important keys that no button of this profile sends. */
export function missingKeys(profile: Profile): string[] {
  return IMPORTANT_KEYS.filter((key) => !sourcesOf(key, profile).length);
}
