import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import { connect, goTo, openWithController, pressInDrawing, RECORD, startExample, test } from "./controller";

test("shows what to do, and connects", async ({ page }) => {
  await openWithController(page);
  await expect(page.getByRole("heading", { name: "Kommt alles an, was du drückst?" })).toBeVisible();
  await expect(page.getByText("Kein Controller")).toBeVisible();
  await page.evaluate(() => (fakeUsb.picksController = false));
  await page.getByRole("button", { name: "Controller verbinden" }).click();
  await expect(page.getByText("Du hast nichts ausgewählt.")).toBeVisible();
  await page.evaluate(() => (fakeUsb.picksController = true));
  await page.getByRole("button", { name: "Controller verbinden" }).click();
  await expect(page.getByText("am Kabel verbunden")).toBeVisible();
});

test("starts with Home, and has the pages in this order", async ({ page }) => {
  await openWithController(page, { isKnown: true });
  await expect(page.getByRole("heading", { name: "Home" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Menü" }).getByRole("button");
  await expect(menu).toHaveText(["Home", "Profile", "Sicherungen", "Demo"]);
  await expect(menu.first()).toHaveAttribute("aria-current", "page");
});

test("explains that something else has the controller", async ({ page }) => {
  await openWithController(page);
  await page.evaluate(() => (fakeUsb.failingClaims = 99));
  await page.getByRole("button", { name: "Controller verbinden" }).click();
  await expect(page.getByRole("heading", { name: "Etwas anderes benutzt gerade den Controller." })).toBeVisible();
  await page.evaluate(() => (fakeUsb.failingClaims = 0));
  await page.getByRole("button", { name: "Erneut verbinden" }).click();
  await expect(page.getByText("am Kabel verbunden")).toBeVisible();
});

test("offers the example where the browser has no USB", async ({ page }) => {
  await page.addInitScript(() => Reflect.deleteProperty(Navigator.prototype, "usb"));
  await page.goto("/");
  await expect(page.getByText("in diesem Browser nicht möglich")).toBeVisible();
  await expect(page.getByRole("button", { name: "Controller verbinden" })).toHaveCount(0);
  await page.getByRole("button", { name: "Beispiel ansehen" }).click();
  await expect(page.getByText("Beispiel-Controller")).toBeVisible();
});

/** What the controller would still have after it was switched off. */
async function savedRecord(page: Page): Promise<string> {
  return page.evaluate(() => Array.from(fakeUsb.saved, (byte) => byte.toString(16).padStart(2, "0")).join(""));
}

test("changes nothing on the controller before it is told to save", async ({ page }) => {
  await connect(page);
  await page.locator('[data-key="Y"]').click();
  await expect(page.getByText("1 Änderung in Profil 1")).toBeVisible();
  await expect(page.getByText("Vor dem Speichern wird der jetzige Stand gesichert.")).toBeVisible();
  await goTo(page, "Home");
  await expect(page.getByText("Getestet wird, was gespeichert ist.")).toBeVisible();
  await goTo(page, "Profile");
  await page.getByRole("button", { name: "Verwerfen" }).click();
  await expect(page.getByText("1 Änderung")).toHaveCount(0);
  expect(await savedRecord(page)).toBe(RECORD);
});

test("saves to a controller, makes a backup before, and undoes it", async ({ page }) => {
  await connect(page);
  await page.locator('[data-key="Y"]').click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert in Profil 1. Gilt am Kabel, nicht für Bluetooth.")).toBeVisible();
  expect(await savedRecord(page)).not.toBe(RECORD);
  await goTo(page, "Home");
  await page.evaluate(() => fakeUsb.press(0x80));
  await expect(page.getByText("kommt von Y oder P1")).toBeVisible();
  await goTo(page, "Sicherungen");
  await expect(page.getByText("vor dem Speichern")).toBeVisible();
  await page.getByRole("button", { name: "Zurückspielen" }).click();
  await expect(page.getByText("Zurückgespielt.")).toBeVisible();
  expect(await savedRecord(page)).toBe(RECORD);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("Rückgängig gemacht.")).toBeVisible();
  expect(await savedRecord(page)).not.toBe(RECORD);
});

test("says what became of it when the cable is pulled while it saves", async ({ page }) => {
  await connect(page);
  await page.locator('[data-key="Y"]').click();
  await page.evaluate(() => { fakeUsb.unplugsAt = { command: 1, offset: 64 }; });
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Das Speichern wurde unterbrochen.")).toBeVisible();
  await expect(page.getByText("Stecke das Kabel an und drücke die Xbox-Taste.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("interrupted.png") });
  await page.evaluate(() => {
    fakeUsb.unplugsAt = null;
    fakeUsb.plugIn();
  });
  await expect(page.getByText("Nicht gespeichert. Die Verbindung brach beim Speichern ab.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("unchanged.png") });
  await page.getByRole("button", { name: "OK" }).click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Gespeichert in Profil 1.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("saved.png") });
});

test("goes on by itself when the controller is back", async ({ page }) => {
  await connect(page);
  await page.locator('[data-key="Y"]').click();
  await page.evaluate(() => fakeUsb.unplug());
  await expect(page.getByText("Der Controller ist seit")).toBeVisible();
  await expect(page.getByText("Deine Änderungen sind noch hier.")).toBeVisible();
  await page.evaluate(() => fakeUsb.plugIn());
  await expect(page.getByText("am Kabel verbunden")).toBeVisible();
  await expect(page.getByText("1 Änderung in Profil 1")).toBeVisible();
});

test("shows what arrives from the controller", async ({ page }) => {
  await connect(page);
  await goTo(page, "Home");
  await expect(page.getByText("Drücke etwas am Controller")).toBeVisible();
  await page.evaluate(() => fakeUsb.press(0x10));
  await expect(page.getByText("kommt von A oder P1")).toBeVisible();
  await page.evaluate(() => fakeUsb.press(0, 512, 1023, [32767, 0, 0, -32768]));
  await expect(page.getByText("LT und RT")).toBeVisible();
  await expect(page.getByText("50 %")).toBeVisible();
  await expect(page.getByText("100 / 0")).toBeVisible();
  await expect(page.getByText("3 von 16 Tasten geprüft")).toBeVisible();
  await page.getByRole("button", { name: "Neu zählen" }).click();
  await expect(page.getByText("0 von 16 Tasten geprüft")).toBeVisible();
});

test("moves the sticks in the drawing on every page that has one", async ({ page }) => {
  await connect(page);
  await page.locator('svg [data-button="L3"]').click();
  for (const name of ["Home", "Profile", "Demo"] as const) {
    await goTo(page, name);
    await page.evaluate(() => fakeUsb.press(0, 0, 0, [-32768, 0, 0, -32768]));
    await expect(page.locator('svg [data-button="L3"]')).toHaveAttribute("transform", "translate(-8 0)");
    await expect(page.locator('svg [data-button="R3"]')).toHaveAttribute("transform", "translate(0 8)");
    if (name === "Profile") await expect(page.locator("svg .ring")).toHaveAttribute("transform", "translate(-8 0)");
    await page.evaluate(() => fakeUsb.press(0));
    await expect(page.locator('svg [data-button="L3"]')).not.toHaveAttribute("transform");
  }
});

test("tests the vibration, and stops when the user goes elsewhere", async ({ page }) => {
  await connect(page);
  await goTo(page, "Demo");
  await page.getByRole("button", { name: "40 %" }).click();
  await page.getByRole("button", { name: "Linker Trigger" }).click();
  await expect(page.getByText("Nur dieser Motor läuft")).toBeVisible();
  await expect.poll(() => page.evaluate(() => fakeUsb.vibrations.at(-1)?.[2])).toBe(40);
  await expect(page.getByRole("heading", { name: "Kein Motor läuft" })).toBeVisible();         // it ends by itself
  await page.getByRole("button", { name: "Autofahren" }).click();
  await page.evaluate(() => fakeUsb.press(0, 0, 1023));
  await expect.poll(() => page.evaluate(() => fakeUsb.vibrations.at(-1)?.[3])).toBeGreaterThan(0);
  await goTo(page, "Profile");
  await expect.poll(() => page.evaluate(() => fakeUsb.vibrations.at(-1)?.slice(2, 6))).toEqual([0, 0, 0, 0]);
});

test("stops the vibration when nobody sees the page any more", async ({ page }) => {
  await connect(page);
  await goTo(page, "Demo");
  await page.getByRole("button", { name: "Autofahren" }).click();
  await page.evaluate(() => fakeUsb.press(0, 0, 1023));
  await expect.poll(() => page.evaluate(() => fakeUsb.vibrations.at(-1)?.[3])).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByRole("heading", { name: "Kein Motor läuft" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => fakeUsb.vibrations.at(-1)?.slice(2, 6))).toEqual([0, 0, 0, 0]);
});

test("keeps backups in the browser, and gives and takes files", async ({ page }) => {
  await connect(page);
  await goTo(page, "Sicherungen");
  await expect(page.getByRole("heading", { name: "Noch keine Sicherung" })).toBeVisible();
  await page.getByRole("button", { name: "Jetzt sichern" }).click();
  await expect(page.getByText("von dir gesichert")).toBeVisible();
  await expect(page.getByText("Auf dem Controller ist genau dieser Stand.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Als Datei speichern" }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^\d{4}-\d\d-\d\d-\d{6}\.bin$/);
  await page.getByRole("button", { name: "Löschen" }).click();
  await expect(page.getByText("Sicherung gelöscht")).toBeVisible();
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("von dir gesichert")).toBeVisible();
  await page.reload();
  await goTo(page, "Sicherungen");
  await expect(page.getByText("Zum Zurückspielen verbinde den Controller.")).toBeVisible();
  await page.locator("input[type=file]").setInputFiles(await file.path());
  await expect(page.getByRole("navigation", { name: "Alle Sicherungen" }).getByRole("button")).toHaveCount(2);
  await page.locator("input[type=file]").setInputFiles("e2e/pages.spec.ts");
  await expect(page.getByRole("alert")).toContainText("pages.spec.ts");
});

test("does everything in the example", async ({ page }) => {
  await startExample(page);
  await page.locator('[data-key="Y"]').click();
  await goTo(page, "Sicherungen");
  await expect(page.getByText("Speichere oder verwirf zuerst deine Änderungen")).toBeVisible();
  await goTo(page, "Profile");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("Speichere Profil 1")).toBeVisible();
  await expect(page.getByText("Gespeichert in Profil 1.")).toBeVisible();
  await page.locator("footer").getByRole("button", { name: "Testen" }).click();
  await pressInDrawing(page, "P1");
  await expect(page.getByText("kommt von Y oder P1")).toBeVisible();
  await page.mouse.up();
  await pressInDrawing(page, "B");                               // after another button had the focus
  await expect(page.getByText("kommt von B oder P2")).toBeVisible();
  await page.mouse.up();
  const { x, y } = await pressInDrawing(page, "L3");
  await page.mouse.move(x + 200, y);
  await expect(page.getByText("100 / 0")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByText("0 / 0")).toHaveCount(2);
  await goTo(page, "Demo");
  await page.getByRole("button", { name: "So stark, wie du drückst" }).click();
  await pressInDrawing(page, "RT");
  await expect(page.locator('svg [data-button="RT"]')).toHaveClass(/shaking/);
  await page.mouse.up();
  await expect(page.locator('svg [data-button="RT"]')).not.toHaveClass(/shaking/);
  await page.getByRole("button", { name: "Anhalten" }).click();
  await goTo(page, "Sicherungen");
  const backups = page.getByRole("navigation", { name: "Alle Sicherungen" }).getByRole("button");
  await expect(backups).toHaveCount(4);
  await backups.last().click();
  await page.getByRole("button", { name: "Zurückspielen" }).click();
  await expect(page.getByText("Zurückgespielt.")).toBeVisible();
  await expect(backups).toHaveCount(5);
  await page.getByRole("button", { name: "Rückgängig" }).click();
  await expect(page.getByText("Rückgängig gemacht.")).toBeVisible();
  await page.getByRole("button", { name: "Beispiel beenden" }).click();
  await expect(page.getByRole("heading", { name: "Noch keine Sicherung" })).toBeVisible();
});

test("shows how to make a saved profile active", async ({ page }) => {
  await startExample(page);
  await page.locator('[data-profile="3"]').click();
  await expect(page.getByText("Dieses Profil ist leer.")).toBeVisible();
  await page.locator('[data-key="A"]').click();
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText("bis Licht 3 leuchtet")).toBeVisible();
  await page.getByRole("button", { name: "Profiltaste drücken" }).click();
  await page.getByRole("button", { name: "Profiltaste drücken" }).click();
  await expect(page.locator('[data-profile="3"]')).toContainText("aktiv");
  await expect(page.getByText("bis Licht 3 leuchtet")).toHaveCount(0);
});

test("can be used with the keyboard", async ({ page }) => {
  await startExample(page);
  await page.getByRole("button", { name: "RB sendet RB" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "RB sendet" })).toBeVisible();
  await goTo(page, "Home");
  await page.getByRole("button", { name: "RB drücken" }).focus();
  await page.keyboard.down("Space");
  await expect(page.getByText("kommt an", { exact: true })).toBeVisible();
  await page.keyboard.up("Space");
  await expect(page.getByText("kommt an", { exact: true })).toHaveCount(0);
});

test("remembers language and appearance", async ({ page }) => {
  await openWithController(page);
  await page.getByRole("button", { name: "Einstellungen" }).click();
  await page.getByRole("button", { name: "Dunkel" }).click();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("button", { name: "Connect controller" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("button", { name: "Connect controller" })).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-appearance", "dark");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle("Ultimate 3 profiles");
});

test("says what restoring would change", async ({ page }) => {
  await startExample(page);
  await goTo(page, "Sicherungen");
  const backups = page.getByRole("navigation", { name: "Alle Sicherungen" }).getByRole("button");
  await expect(backups).toContainText(["1 anders", "2 anders", "2 anders"]);
  await expect(page.getByText("Zurückspielen ändert nur Profil 2.")).toBeVisible();
  await expect(page.getByText("bleibt gleich")).toHaveCount(2);
  await backups.last().click();
  await expect(page.getByText("Zurückspielen ändert Profil 1 und 2.")).toBeVisible();
  await expect(page.getByText("wird ersetzt")).toHaveCount(2);
});

test("opens a backup in its place on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await startExample(page);
  await goTo(page, "Sicherungen");
  const last = page.locator(".entry").last();
  await last.getByRole("button").click();
  await expect(last.getByText("Zurückspielen ändert Profil 1 und 2.")).toBeInViewport();
  await expect(page.getByRole("button", { name: "Zurückspielen" })).toHaveCount(1);
  await last.getByRole("button", { name: "Zurückspielen" }).click();
  await expect(page.getByText("Zurückgespielt.")).toBeInViewport();
});

test("has large buttons for a finger to choose what to change", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startExample(page);
  const which = page.getByRole("group", { name: "Welche Taste" });
  await which.getByRole("button", { name: "P2" }).click();
  await page.locator('[data-key="Y"]').click();
  await expect(which.getByRole("button", { name: "P2" })).toContainText("sendet Y");
  await expect(page.getByText("vorher B, noch nicht gespeichert")).toBeVisible();
  await which.getByRole("combobox", { name: "Andere Taste wählen" }).selectOption("LB");
  await page.locator('[data-key="RB"]').click();
  await expect(page.locator(".drawing").getByRole("button", { name: "LB sendet RB" })).toBeVisible();
  await expect(page.locator("footer")).toContainText("2 Änderungen");
});

for (const { height, isDrawingPinned } of [
  { height: 844, isDrawingPinned: true }, { height: 700, isDrawingPinned: true }, { height: 600, isDrawingPinned: false },
]) {
  test(`keeps the button that stops the motors in its place on a phone, ${height} pixels high`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height });
    await startExample(page);
    await goTo(page, "Demo");
    await page.getByRole("button", { name: "Herzschlag" }).click();
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
    const topbar = await page.locator("aside").boundingBox();
    const drawing = await page.locator(".stage").boundingBox();
    const status = await page.locator(".status").boundingBox();
    const above = isDrawingPinned ? drawing : topbar;
    expect(status!.y).toBeCloseTo(isDrawingPinned ? 300 : 52, 0);
    expect(above!.y + above!.height).toBeLessThanOrEqual(status!.y + 1);
    await expect(page.getByRole("button", { name: "Anhalten" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("button", { name: "So stark, wie du drückst" })).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("navigation", { name: "Menü" })).toBeInViewport({ ratio: 1 });
  });
}

test("never hides what the tab key reaches on a phone", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await startExample(page);
  await page.locator('[data-key="Y"]').click();
  for (const name of ["Profile", "Demo", "Sicherungen"] as const) {
    await goTo(page, name);
    for (const key of ["Tab", "Shift+Tab"]) {
      for (let step = 0; step < 30; step++) {
        await page.keyboard.press(key);
        const hidden = await page.evaluate(() => {
          const focused = document.activeElement;
          if (!focused || focused === document.body || focused.closest("svg")) return null;
          const { left, top, width, height } = focused.getBoundingClientRect();
          const above = document.elementFromPoint(left + width / 2, top + height / 2);
          const isVisible = above && (focused.contains(above) || above.contains(focused) || focused.closest("label")?.contains(above));
          return isVisible ? null : focused.outerHTML.slice(0, 120);
        });
        expect(hidden, `${name}, ${key} ${step + 1}`).toBeNull();
      }
    }
  }
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("offers the example, because the system there keeps the controller", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/");
    await expect(page.getByText("auf diesem Gerät nicht möglich")).toBeVisible();
    await expect(page.getByRole("button", { name: "Controller verbinden" })).toHaveCount(0);
    await page.getByRole("button", { name: "Link für den Mac kopieren" }).click();
    await expect(page.getByRole("button", { name: "Link kopiert" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(page.url());
    await page.getByRole("button", { name: "Beispiel ansehen" }).click();
    await expect(page.getByText("Beispiel-Controller")).toBeVisible();
  });
});
