/** Whether everything has room and can be read, in every size, in both languages, light and dark. */
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { goTo, pressInDrawing, startExample, test } from "./controller";

const SIZES = [
  { name: "wide", width: 1900, height: 1000 },
  { name: "laptop", width: 1280, height: 800 },
  { name: "rail", width: 1024, height: 768 },
  { name: "tablet", width: 820, height: 1100 },
  { name: "narrowest rail", width: 720, height: 1000 },
  { name: "phone", width: 390, height: 844 },
  { name: "narrowest", width: 340, height: 700 },
];
const LOOKS = [{ language: "de", appearance: "dark" }, { language: "en", appearance: "light" }];

function findCutOffTexts(): string[] {
  const found = document.documentElement.scrollWidth > innerWidth ? ["the page is wider than the window"] : [];
  for (const element of document.querySelectorAll(".app button, .app :is(h1, h2, h3, h4, p, li, b, small, label)")) {
    const isOnlyToBeHeard = [...document.querySelectorAll(".app *")]
      .some((around) => getComputedStyle(around).clipPath !== "none" && around.contains(element));
    if (isOnlyToBeHeard) continue;
    const isCut = element.scrollWidth > element.clientWidth + 1 && getComputedStyle(element).display !== "inline";
    if (isCut) found.push(`cut off: ${element.textContent?.trim().slice(0, 40)}`);
  }
  return found;
}

/** A finger needs 44 pixels. Only the buttons in the drawing are smaller, a phone has large ones for P1 and P2. */
function findSmallTargets(): string[] {
  const targets = [...document.querySelectorAll<HTMLElement>(".app :is(button, select, input:not([type=file]), summary)")];
  return targets.filter((target) => target.getClientRects().length && target.getBoundingClientRect().height < 44)
    .map((target) => `only ${target.getBoundingClientRect().height} pixels high: ${target.textContent.trim().slice(0, 40)}`);
}

/** WCAG AA wants a contrast of 4.5 between a text and what is behind it. */
function findPaleTexts(): string[] {
  const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 });
  const pen = canvas.getContext("2d", { willReadFrequently: true })!;
  function colorOf(name: string): number[] {
    pen.clearRect(0, 0, 1, 1);
    pen.fillStyle = name;
    pen.fillRect(0, 0, 1, 1);
    return Array.from(pen.getImageData(0, 0, 1, 1).data);
  }
  function luminance(color: number[]): number {
    const [red = 0, green = 0, blue = 0] = color.map((value) => value / 255)
      .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  }
  function backgroundOf(element: Element | null): number[] {
    for (let at = element; at; at = at.parentElement) {
      const color = colorOf(getComputedStyle(at).backgroundColor);
      if ((color[3] ?? 0) > 250) return color;
    }
    return [255, 255, 255, 255];
  }
  const found = new Set<string>();
  for (const element of document.querySelectorAll(".app *")) {
    const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());
    if (!hasText || !element.getClientRects().length || element.closest("button:disabled")) continue;
    const drawing: Element | null = element.closest("svg");
    const pad = drawing && element.parentElement?.querySelector(".pad, .mark circle");
    const style = getComputedStyle(element);
    const front = colorOf(drawing ? style.fill : style.color);
    const isOnPad = pad && element.parentElement !== drawing;
    const behind = isOnPad ? colorOf(getComputedStyle(pad).fill) : backgroundOf(drawing?.parentElement ?? element);
    const [bright = 0, dark = 0] = [luminance(front), luminance(behind)].sort((one, other) => other - one);
    const contrast = (bright + 0.05) / (dark + 0.05);
    if (contrast < 4.5) found.add(`contrast ${contrast.toFixed(2)}: ${element.textContent?.trim().slice(0, 40)}`);
  }
  return [...found];
}

for (const { name, width, height } of SIZES) {
  for (const { language, appearance } of LOOKS) {
    test(`has room and contrast: ${name}, ${language}, ${appearance}`, async ({ page }, info) => {
      const problems: string[] = [];
      async function look(state: string): Promise<void> {
        await page.waitForTimeout(150);                      // until colours have changed
        const found = [
          ...await page.evaluate(findCutOffTexts), ...await page.evaluate(findPaleTexts),
          ...await page.evaluate(findSmallTargets),
        ];
        problems.push(...found.map((problem) => `${state}: ${problem}`));
        await page.screenshot({ path: info.outputPath(`${state}.png`) });
      }
      await page.setViewportSize({ width, height });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await startExample(page);
      await changeAndLook(page, language, appearance, look);
      expect(problems).toEqual([]);
    });
  }
}

async function changeAndLook(
  page: Page, language: string, appearance: string, look: (state: string) => Promise<void>,
): Promise<void> {
  // everything is found by its German name first, the language changes only for the pictures
  async function show(state: string): Promise<void> {
    await switchTo(language, appearance);
    await look(state);
    await switchTo("de", appearance);
  }
  async function switchTo(wanted: string, wantedAppearance: string): Promise<void> {
    await page.locator(".settings .opener").click();
    await page.getByRole("button", { name: wanted === "de" ? "Deutsch" : "English" }).click();
    const names: Record<string, RegExp> = { dark: /^(Dunkel|Dark)$/, light: /^(Hell|Light)$/ };
    await page.getByRole("button", { name: names[wantedAppearance] ?? "System" }).click();
    await page.keyboard.press("Escape");
  }

  await show("1 profiles");
  await page.locator('[data-key="LB"]').click();
  await page.locator('svg [data-button="Menu"]').click();
  await page.locator('[data-key="nothing"]').click();
  await show("2 changed");
  await page.getByRole("button", { name: "Verwerfen" }).click();
  await page.locator('[data-profile="3"]').click();
  await page.locator('[data-key="Right"]').click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await page.getByText("bis Licht 3 leuchtet").waitFor();
  await show("3 saved");
  await goTo(page, "Sicherungen");
  await show("4 backups");
  await goTo(page, "Home");
  await pressInDrawing(page, "P1");
  await page.mouse.up();
  await show("5 test");
  await goTo(page, "Demo");
  await page.getByRole("button", { name: "Autofahren" }).click();
  await show("6 vibration");
  await page.getByRole("button", { name: "Beispiel beenden" }).click();
  await show("7 start");
  await goTo(page, "Sicherungen");
  await show("8 no backup");
  await page.locator(".settings .opener").click();
  await look("9 settings");
}

/** Where the body of the controller is in the window, in whole pixels. */
async function placeOfDrawing(page: Page): Promise<number[]> {
  const box = await page.locator(".drawing .body").boundingBox();
  if (!box) throw new Error("there is no drawing");
  return [box.x, box.y, box.width, box.height].map(Math.round);
}

for (const { name, width, height } of SIZES.filter((size) => size.width >= 720)) {
  test(`keeps the drawing in its place: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    const place = await placeOfDrawing(page);
    await startExample(page);
    expect(await placeOfDrawing(page), "Profile").toEqual(place);
    await page.locator('[data-key="Y"]').click();
    await expect(page.locator("footer")).toBeVisible();
    expect(await placeOfDrawing(page), "Profile with the message bar").toEqual(place);
    for (const other of ["Home", "Demo"] as const) {
      await goTo(page, other);
      expect(await placeOfDrawing(page), other).toEqual(place);
    }
  });
}

for (const { name, width, height } of [
  { name: "desktop", width: 1440, height: 900 },
  { name: "tablet", width: 834, height: 1112 },
  { name: "phone", width: 390, height: 844 },
]) {
  test(`shows drawing, keys and saving at once: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await startExample(page);
    await page.locator('[data-key="Y"]').click();
    const bar = await page.locator("footer").boundingBox();
    const lastKey = await page.locator('[data-key="nothing"]').boundingBox();
    await expect(page.locator(".drawing .body")).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "Speichern" })).toBeInViewport({ ratio: 1 });
    expect(lastKey!.y + lastKey!.height).toBeLessThanOrEqual(bar!.y);
    expect(await page.evaluate(() => scrollY)).toBe(0);
  });
}
