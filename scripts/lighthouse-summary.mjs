#!/usr/bin/env node
// Reads the Lighthouse CI filesystem upload (lhci-report/manifest.json) and
// writes the medians of the 3 runs as a markdown table — to stdout and, in
// Actions, to the job summary. Fails if any run didn't load the preview
// itself (Vercel's login page, an error page, a redirect elsewhere), so a
// blocked preview can never pass as a fast page (issue #7).
//
//   node scripts/lighthouse-summary.mjs <outputDir> <expected-url>
import { readFileSync, appendFileSync } from "node:fs";

const [dir = "lhci-report", expected] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(`${dir}/manifest.json`, "utf8"));
const lhrs = manifest.map((m) => JSON.parse(readFileSync(m.jsonPath, "utf8")));

const problems = [];
for (const lhr of lhrs) {
  if (lhr.runtimeError) problems.push(`runtime error: ${lhr.runtimeError.code}`);
  if (expected && new URL(lhr.finalDisplayedUrl).origin !== new URL(expected).origin) {
    problems.push(`ended on ${new URL(lhr.finalDisplayedUrl).origin} instead of the preview`);
  }
}

const median = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const score = (id) => (lhr) => Math.round((lhr.categories[id]?.score ?? 0) * 100);
const audit = (id) => (lhr) => lhr.audits[id]?.numericValue ?? NaN;
const scriptKb = (lhr) =>
  (lhr.audits["resource-summary"]?.details?.items ?? []).find((i) => i.resourceType === "script")
    ?.transferSize / 1024;

// Thresholds are read from lighthouserc.json, the one place they live.
const assertions = JSON.parse(readFileSync("lighthouserc.json", "utf8")).ci.assert.assertions;
const limit = (key, fmt) => {
  const opts = assertions[key]?.[1] ?? {};
  if (opts.minScore !== undefined) return opts.minScore === 1 ? "= 100" : `≥ ${Math.round(opts.minScore * 100)}`;
  if (opts.maxNumericValue !== undefined) return `≤ ${fmt(opts.maxNumericValue)}`;
  return "";
};
const ms = (v) => `${Math.round(v)} ms`;

const rows = [
  ["Performance", score("performance"), (v) => `${v}`, limit("categories:performance")],
  ["Accessibility", score("accessibility"), (v) => `${v}`, limit("categories:accessibility")],
  ["Best Practices", score("best-practices"), (v) => `${v}`, limit("categories:best-practices")],
  ["SEO (without is-crawlable)", score("seo"), (v) => `${v}`, limit("categories:seo")],
  ["CLS", audit("cumulative-layout-shift"), (v) => v.toFixed(3), limit("cumulative-layout-shift", (v) => `${v}`)],
  ["LCP", audit("largest-contentful-paint"), ms, limit("largest-contentful-paint", ms)],
  ["TBT", audit("total-blocking-time"), ms, limit("total-blocking-time", ms)],
  ["FCP", audit("first-contentful-paint"), (v) => `${Math.round(v)} ms`, ""],
  ["Speed Index", audit("speed-index"), (v) => `${Math.round(v)} ms`, ""],
  ["Script transferred", scriptKb, (v) => `${v.toFixed(1)} kB`, ""],
];

// Audits that cost points in a category, from the median-performance run, so
// a red check says what to fix without opening the HTML report.
function failingAudits() {
  const perf = lhrs.map(score("performance"));
  const rep = lhrs[perf.indexOf(median(perf))] ?? lhrs[0];
  const lines = [];
  for (const [id, cat] of Object.entries(rep?.categories ?? {})) {
    if (id === "performance") continue;
    for (const ref of cat.auditRefs) {
      const a = rep.audits[ref.id];
      if (ref.weight > 0 && a && a.score !== null && a.score < 1) {
        lines.push(`- ${cat.title}: \`${ref.id}\` — ${a.title}${a.displayValue ? ` (${a.displayValue})` : ""}`);
      }
    }
  }
  return lines.length ? ["Audits losing points (outside Performance):", ...lines, ""] : [];
}

const md = [
  `### Lighthouse, mobile, median of ${lhrs.length} runs`,
  "",
  `URL: ${expected ?? lhrs[0]?.requestedUrl} · Lighthouse ${lhrs[0]?.lighthouseVersion}`,
  "",
  "| metric | median | runs | threshold |",
  "|---|---:|---|---|",
  ...rows.map(([name, get, fmt, target]) => {
    const vals = lhrs.map(get);
    return `| ${name} | **${fmt(median(vals))}** | ${vals.map(fmt).join(" · ")} | ${target} |`;
  }),
  "",
  ...failingAudits(),
  ...(problems.length ? ["**Not a valid measurement:**", ...problems.map((p) => `- ${p}`), ""] : []),
].join("\n");

process.stdout.write(md);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, md);
if (problems.length) {
  console.error(`::error::Lighthouse did not measure the preview: ${problems.join("; ")}`);
  process.exit(1);
}
