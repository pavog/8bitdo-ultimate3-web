import { browserStorage } from "../core/storage";
import type { Language } from "../texts/texts.svelte";
import { language, speak } from "../texts/texts.svelte";

export const APPEARANCES = ["system", "light", "dark"] as const;
export type Appearance = (typeof APPEARANCES)[number];

let appearance = $state<Appearance>("system");

function keep(name: string, value: string): void {
  try {
    browserStorage.write(name, value);
  } catch {
    // the setting works until the page is closed, that is enough
  }
}

function show(): void {
  document.documentElement.lang = language();
  document.documentElement.dataset["appearance"] = appearance;
}

export const settings = {
  get appearance(): Appearance {
    return appearance;
  },
  set appearance(wanted: Appearance) {
    appearance = wanted;
    keep("appearance", wanted);
    show();
  },
  get language(): Language {
    return language();
  },
  set language(wanted: Language) {
    speak(wanted);
    keep("language", wanted);
    show();
  },
};

/** Call this before anything is shown. */
export function loadSettings(): void {
  const wanted = browserStorage.read("language") ?? navigator.language.slice(0, 2);
  speak(wanted === "de" ? "de" : "en");
  appearance = APPEARANCES.find((name) => name === browserStorage.read("appearance")) ?? "system";
  show();
}
