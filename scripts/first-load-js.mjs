#!/usr/bin/env node
// First Load JS of `/`, measured from a `next build` output (issue #7).
//
// Next 16 no longer prints per-route sizes in the build output, so this
// counts what the prerendered `/` actually asks the browser for: every
// <script src> and <link rel="preload|modulepreload" as="script"> under
// /_next/static/ in .next/server/app/index.html, read back from
// .next/static/ and gzipped (level 9, like the old "First Load JS" column).
// Inline flight-data scripts are page data, not JS bundles, and are left out.
//
//   node scripts/first-load-js.mjs <app-dir>              → JSON on stdout
//   node scripts/first-load-js.mjs --compare base.json pr.json \
//        [--max-growth 0.10] [--justified]                → markdown, exit 1 over budget
//
// No dependencies: runs before or after `npm ci`.
import { readFileSync, appendFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

const args = process.argv.slice(2);

function measure(appDir) {
  const html = readFileSync(join(appDir, ".next/server/app/index.html"), "utf8");
  const urls = new Set();
  const tag = /<(script|link)\b[^>]*>/gi;
  for (const [el, name] of html.matchAll(tag)) {
    const attr = (key) => el.match(new RegExp(`\\s${key}="([^"]*)"`, "i"))?.[1];
    let url;
    if (name.toLowerCase() === "script") url = attr("src");
    else if (/^(preload|modulepreload)$/i.test(attr("rel") ?? "") && (attr("as") ?? "script") === "script") url = attr("href");
    if (!url) continue;
    const path = url.split(/[?#]/)[0];
    if (path.startsWith("/_next/static/") && path.endsWith(".js")) urls.add(path);
  }
  if (urls.size === 0) throw new Error("no /_next/static/*.js referenced by index.html; did the build run?");
  const files = [...urls].sort().map((url) => {
    const buf = readFileSync(join(appDir, ".next/static", url.slice("/_next/static/".length)));
    return { url, bytes: buf.length, gzip: gzipSync(buf, { level: 9 }).length };
  });
  const sum = (k) => files.reduce((n, f) => n + f[k], 0);
  return { route: "/", files: files.length, bytes: sum("bytes"), gzip: sum("gzip"), detail: files };
}

const kb = (n) => `${(n / 1024).toFixed(1)} kB`;

function compare(basePath, prPath, maxGrowth, justified) {
  const base = JSON.parse(readFileSync(basePath, "utf8"));
  const pr = JSON.parse(readFileSync(prPath, "utf8"));
  const growth = (pr.gzip - base.gzip) / base.gzip;
  const over = growth > maxGrowth;
  const pct = `${growth >= 0 ? "+" : ""}${(growth * 100).toFixed(1)}%`;
  const verdict = !over
    ? `Within budget (max +${(maxGrowth * 100).toFixed(0)}%).`
    : justified
      ? `Over budget (max +${(maxGrowth * 100).toFixed(0)}%), accepted: the PR carries the \`js-budget:justified\` label, so the reason has to be in its description.`
      : `Over budget (max +${(maxGrowth * 100).toFixed(0)}%). Shrink it, or explain why in the PR description and add the \`js-budget:justified\` label.`;
  const md = [
    "### First Load JS of `/` (gzip)",
    "",
    "| | files | raw | gzip |",
    "|---|---:|---:|---:|",
    `| \`main\` | ${base.files} | ${kb(base.bytes)} | ${kb(base.gzip)} |`,
    `| this PR | ${pr.files} | ${kb(pr.bytes)} | ${kb(pr.gzip)} |`,
    "",
    `Change: **${pct}**. ${verdict}`,
    "",
  ].join("\n");
  process.stdout.write(md);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
  if (over && !justified) {
    console.error(`::error::First Load JS of / grew ${pct} against main (budget +${(maxGrowth * 100).toFixed(0)}%)`);
    process.exit(1);
  }
}

if (args[0] === "--compare") {
  const i = args.indexOf("--max-growth");
  compare(args[1], args[2], i > -1 ? Number(args[i + 1]) : 0.1, args.includes("--justified"));
} else {
  process.stdout.write(JSON.stringify(measure(args[0] ?? "."), null, 2) + "\n");
}
