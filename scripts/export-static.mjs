// Exports the Next.js static output for the Android WebView shell.
// Usage: NEXT_PUBLIC_STATIC_EXPORT=1 npm run build && node scripts/export-static.mjs
// Result: android/app/src/main/assets/web/ holds index.html, history.html,
// chat.html and next/static assets. No external service is contacted: the
// model-backed API routes return the same "not configured" 503 responses as
// the web app running without keys.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const root = process.cwd();
const build = join(root, ".next");
const nextOut = join(build, "server", "app");
const assetsWeb = join(root, "android", "app", "src", "main", "assets", "web");

if (!existsSync(join(build, "BUILD_ID"))) {
  console.error("Missing .next build. Run `NEXT_PUBLIC_STATIC_EXPORT=1 npm run build` first.");
  process.exit(1);
}

rmSync(assetsWeb, { recursive: true, force: true });
mkdirSync(assetsWeb, { recursive: true });

// Static assets (JS/CSS chunks referenced by pages) under next/static/.
cpSync(join(build, "static"), join(assetsWeb, "next", "static"), { recursive: true });

function exportPage(page) {
  const source = join(nextOut, page === "." ? "index.html" : `${page}.html`);
  if (!existsSync(source)) throw new Error(`Missing prerendered page: ${page}`);
  const html = readFileSync(source, "utf8").replaceAll("/_next/", "next/");
  writeFileSync(join(assetsWeb, page === "." ? "index.html" : `${page}.html`), html);
}

exportPage(".");
exportPage("history");
exportPage("chat");

console.log(`Exported pages to ${assetsWeb}`);
