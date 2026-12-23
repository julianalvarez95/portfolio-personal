import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "./fixtures";

// Accessibility gate (issue #6). Runs inside the existing "Playwright (4
// projects)" CI job, which is already a required check on main — this
// spec runs under desktop-chromium, mobile-chromium and reduced-motion
// (desktop-webkit only matches layout.spec.ts).
//
// Every section is scrolled into view first: sections enter through
// <Reveal>, which keeps them at opacity 0 until intersected, and axe can't
// judge the contrast of text it can't see. Reveal's transitions run on
// wall-clock time (the fixtures' fake clock doesn't touch CSS), so the
// scan waits for every finite animation to settle before it runs.

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BLOCKING = new Set(["serious", "critical"]);

async function revealEverySection(page: Page) {
  // Step down the page half a viewport at a time rather than jumping to
  // each section: a tall section can hold several Reveal wrappers, and each
  // one only flips once enough of it intersects.
  const { scrollHeight, step } = await page.evaluate(() => ({
    scrollHeight: document.documentElement.scrollHeight,
    step: Math.max(200, Math.floor(window.innerHeight / 2)),
  }));
  for (let y = 0; y <= scrollHeight; y += step) {
    // "instant": globals.css sets scroll-behavior: smooth, which would let
    // the real position lag behind the loop and skip the bottom sections.
    await page.evaluate(
      (top) => window.scrollTo({ top, behavior: "instant" }),
      y,
    );
    // Real time, not the page's fake clock: IntersectionObserver delivery
    // needs a rendering frame.
    await page.waitForTimeout(100);
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  // Every Reveal wrapper must have flipped: axe skips opacity-0 text, so an
  // unrevealed section would pass the scan without being checked.
  await expect(page.locator("main [data-reveal]").first()).toBeAttached();
  await expect(page.locator("main [data-reveal]:not([data-revealed])")).toHaveCount(0);

  // Let every finite animation/transition settle (Reveal's entrances run
  // on wall-clock CSS time). Infinite ones, like ScrollIndicator's drop,
  // never finish and don't affect contrast.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === "running" &&
            a.effect?.getTiming().iterations !== Infinity,
        )
        .map((a) => a.finished.catch(() => undefined)),
    ),
  );
}

test.describe("accessibility (axe)", () => {
  test("home page has no serious or critical violations", async ({ page }, testInfo) => {
    await page.goto("/");
    await revealEverySection(page);

    const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
    const blocking = results.violations.filter((v) => BLOCKING.has(v.impact ?? ""));

    // Readable failure: rule, impact, help text and the offending selectors.
    const report = blocking
      .map(
        (v) =>
          `[${v.impact}] ${v.id}: ${v.help}\n` +
          v.nodes.map((n) => `    ${n.target.join(" ")}`).join("\n"),
      )
      .join("\n");
    await testInfo.attach("axe-violations.json", {
      body: JSON.stringify(results.violations, null, 2),
      contentType: "application/json",
    });
    // Checks axe couldn't decide (e.g. contrast over translucent layers).
    // Not a failure, but kept in the report for a human look.
    await testInfo.attach("axe-incomplete.json", {
      body: JSON.stringify(results.incomplete, null, 2),
      contentType: "application/json",
    });

    expect(blocking, report).toEqual([]);
  });
});
