/** What the tests in a browser share: a page with a simulated controller, and what a user does with it. */
import type { Page } from "@playwright/test";
import { expect, test as base } from "@playwright/test";
import cases from "../tests/cases.json" with { type: "json" };
import type { FakeOptions, FakeUsb } from "../tests/fake-usb";
import { installFakeUsb } from "../tests/fake-usb";

declare global {
  // eslint-disable-next-line no-var
  var fakeUsb: FakeUsb;
}

/** Profile 1 has P1 = A and P2 = B. */
export const RECORD = cases.records.find(({ name }) => name === "paddles")!.bytes;

/** Every test fails if the page reports an error, which includes everything that its security policy forbids. */
export const test = base.extend<{ errors: string[] }>({
  errors: [async ({ page }, use) => {
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(String(error)));
    page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
    await use(errors);
    expect(errors).toEqual([]);
  }, { auto: true }],
});

export async function openWithController(page: Page, options: Partial<FakeOptions> = {}): Promise<void> {
  await page.addInitScript(installFakeUsb, { record: RECORD, ...options });
  await page.goto("/");
}

export async function connect(page: Page): Promise<void> {
  await openWithController(page);
  await page.getByRole("button", { name: "Controller verbinden" }).click();
  await goToProfiles(page);
}

export async function startExample(page: Page): Promise<void> {
  await page.goto("/");
  await page.getByRole("button", { name: "Beispiel ansehen" }).click();
  await goToProfiles(page);
}

/** Most tests change something, so they go on from there. */
async function goToProfiles(page: Page): Promise<void> {
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  await goTo(page, "Profile");
  await expect(page.getByRole("heading", { name: "P1 sendet" })).toBeVisible();
}

export async function goTo(page: Page, name: "Home" | "Profile" | "Sicherungen" | "Demo"): Promise<void> {
  await page.getByRole("navigation", { name: "Menü" }).getByRole("button", { name }).click();
}

/** Puts the mouse on a button in the drawing and presses it, where its name is: the body covers a part of some. */
export async function pressInDrawing(page: Page, button: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(`svg [data-button="${button}"] text`).boundingBox();
  if (!box) throw new Error(`${button} is not visible`);
  const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  await page.mouse.move(middle.x, middle.y);
  await page.mouse.down();
  return middle;
}
