import { defineConfig } from "@playwright/test";

const ADDRESS = "http://localhost:4174";

/** Runs the built page, because only that one has the content security policy. */
export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  timeout: 20_000,
  expect: { timeout: 4000 },
  reporter: "line",
  use: { baseURL: ADDRESS, channel: "chrome", locale: "de-DE", timezoneId: "Europe/Berlin", actionTimeout: 4000 },
  // the lock would refuse to start while somebody looks at the page with "npm run preview"; both only read the files
  webServer: { command: "npx vite preview --port 4174 --strictPort --bypass-lock", url: ADDRESS },
});
