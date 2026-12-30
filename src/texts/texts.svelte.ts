/** Everything that the page says, in the language of the user. */
import type { Values } from "../core/problem";
import { Problem } from "../core/problem";
import { de, problemsDe, termsDe } from "./de";
import { en, problemsEn } from "./en";

export type Language = "de" | "en";
export type TextKey = keyof typeof de;
export type ProblemCode = keyof typeof problemsDe;

export interface Explanation {
  what: string;
  meaning: string;
  remedy: string;
}

const TEXTS: Record<Language, Record<TextKey, string>> = { de, en };
const PROBLEMS: Record<Language, Record<ProblemCode, Explanation>> = { de: problemsDe, en: problemsEn };
// the names in the format are English words already
const TERMS: Record<Language, Readonly<Record<string, string>>> = { de: termsDe, en: {} };

// "{count}" in "{count} changes"
const GAP = /\{(?<name>\w+)\}/g;

let current = $state<Language>("en");

export function language(): Language {
  return current;
}

export function speak(wanted: Language): void {
  current = wanted;
}

function fill(text: string, values: Values): string {
  return text.replace(GAP, (gap, name: string) => {
    const value = values[name] ?? gap;
    return value instanceof Problem ? explain(value).what : String(value);
  });
}

export function t(key: TextKey, values: Values = {}): string {
  return fill(TEXTS[current][key], values);
}

/** The word for a key, a motor or an option of a profile. A name that has no word of its own stays as it is. */
export function term(kind: "key" | "motor" | "option", name: string): string {
  return TERMS[current][`${kind}.${name}`] ?? name;
}

/** The mode of the controller that a record belongs to. */
export function modeName(name: string): string {
  if (name === "cable" || name === "Bluetooth") return t(`mode.${name}`);
  return t("mode.unknown", { name });
}

export function explain({ code, values }: Problem): Explanation {
  const { what, meaning, remedy } = PROBLEMS[current][code];
  return { what: fill(what, values), meaning: fill(meaning, values), remedy: fill(remedy, values) };
}

/** "1, 2 and 3" */
export function listing(words: readonly (string | number)[], joined: "list" | "test.or" = "list"): string {
  const last = words.at(-1) ?? "";
  if (words.length < 2) return String(last);
  return t(joined, { first: words.slice(0, -1).join(", "), last });
}

export function sentence(words: string): string {
  return words.charAt(0).toUpperCase() + words.slice(1);
}
