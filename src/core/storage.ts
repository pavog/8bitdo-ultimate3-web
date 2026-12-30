/** What the browser keeps for this page. A browser can refuse that, so nobody else uses `localStorage` directly. */
export interface Storage {
  /** `null` if there is nothing under this name. */
  read(name: string): string | null;
  /** Throws if the browser refuses, or if it kept something else. */
  write(name: string, text: string): void;
}

const PREFIX = "ultimate3.";         // pages of the same GitHub account share their storage

export const browserStorage: Storage = {
  read(name) {
    try {
      return localStorage.getItem(PREFIX + name);
    } catch {
      return null;
    }
  },
  write(name, text) {
    localStorage.setItem(PREFIX + name, text);
    if (localStorage.getItem(PREFIX + name) !== text) throw new Error("it was not kept");
  },
};

/** Forgets everything when the page is closed. */
export class PassingStorage implements Storage {
  readonly #texts = new Map<string, string>();

  read(name: string): string | null {
    return this.#texts.get(name) ?? null;
  }

  write(name: string, text: string): void {
    this.#texts.set(name, text);
  }
}
