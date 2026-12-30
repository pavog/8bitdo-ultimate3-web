import { svelte } from "@sveltejs/vite-plugin-svelte";
import type { Plugin } from "vite";
import { defaultClientConditions } from "vite";
import { defineConfig } from "vitest/config";

const CONTENT_SECURITY_POLICY = [
  "default-src 'none'", "script-src 'self'", "style-src 'self'", "img-src 'self'", "connect-src 'none'",
  "base-uri 'none'", "form-action 'none'",
].join("; ");

/** Makes the browser enforce that the published page loads nothing from elsewhere and sends nothing anywhere. */
function contentSecurityPolicy(): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [{
      tag: "meta",
      attrs: { "http-equiv": "Content-Security-Policy", content: CONTENT_SECURITY_POLICY },
      injectTo: "head-prepend",
    }],
  };
}

export default defineConfig(({ mode }) => ({
  base: "./",                                  // GitHub Pages serves the page from a folder
  plugins: [svelte(), contentSecurityPolicy()],
  build: { modulePreload: { polyfill: false } },
  // without this, the tests would get the parts of Svelte that are made for a server
  resolve: { conditions: mode === "test" ? ["browser"] : [...defaultClientConditions] },
  test: { include: ["tests/**/*.test.ts"] },
}));
