import { test as base } from "@playwright/test";
import { test, expect, type Page } from "./fixtures";
import { site } from "../src/data/site";
import { caseStudies } from "../src/data/experience";
import { lab } from "../src/data/lab";
import { renderCountUpInitial } from "../src/lib/useCountUp";

// Issue #5: stats are real text from the server; the count-up is an
// aria-hidden overlay that only runs with JS, for stats that start off
// screen, and never under prefers-reduced-motion.

// Every stat on the page, in page order: Now, each case study, Lab.
const EXPECTED: string[] = [
  ...site.metaStats.map((s) => s.value),
  ...caseStudies.flatMap((entry) => (entry.stats ?? []).map((s) => s.value)),
  ...lab.stats.map((s) => s.value),
];

// A case-study stat with a number big enough that a mid-animation frame is
// distinguishable from both 0 and the final value.
const target = caseStudies
  .flatMap((entry) => entry.stats ?? [])
  .find((s) => Number.parseFloat(s.value.replace(/[^\d.]/g, "")) >= 100);
if (!target) throw new Error("no case-study stat with a value >= 100");
const FINAL = target.value;
const ZERO = renderCountUpInitial(FINAL);

function statBlock(page: Page) {
  return page
    .locator("[data-stat]")
    .filter({ has: page.locator("[data-stat-final]", { hasText: FINAL }) })
    .first();
}

async function size(locator: ReturnType<Page["locator"]>) {
  const box = await locator.boundingBox();
  return box && { width: box.width, height: box.height };
}

/** Product of opacity up the ancestor chain, plus visibility: what a person actually sees. */
async function effectiveOpacity(page: Page, selector: string, index: number) {
  return page.locator(selector).nth(index).evaluate((el) => {
    let opacity = 1;
    let node: Element | null = el;
    while (node) {
      const style = getComputedStyle(node);
      if (style.visibility === "hidden" || style.display === "none") return 0;
      opacity *= Number.parseFloat(style.opacity);
      node = node.parentElement;
    }
    return opacity;
  });
}

test.describe("stats — count-up", () => {
  test("an off-screen stat counts up from zero over its final value, without moving the layout", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "covered by the reduced-motion test below"
    );
    await page.goto("/");

    const block = statBlock(page);
    const value = block.locator("[data-stat-value]");
    const counter = block.locator("[data-stat-counter]");
    const final = block.locator("[data-stat-final]");

    // Hydrated and primed: the overlay shows the start, the real text is
    // faded but still there for screen readers and for sizing.
    await expect(value).toHaveAttribute("data-counting", "");
    await expect(counter).toHaveText(ZERO);
    await expect(counter).toHaveAttribute("aria-hidden", "true");
    await expect(final).toHaveText(FINAL);

    // Stats already on screen when the page loaded are never rewound to 0.
    const primedOnScreen = await page.evaluate(() =>
      Array.from(document.querySelectorAll("[data-stat-value][data-counting]")).filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
      }).length
    );
    expect(primedOnScreen).toBe(0);

    // fixtures.ts installs a fake clock, but installed time still flows at
    // wall-clock speed: pause it before the stat enters the viewport, or
    // the 900 ms count-up finishes on its own during the settle wait below.
    const now = await page.evaluate(() => Date.now());
    await page.clock.pauseAt(now + 1_000);

    await block.scrollIntoViewIfNeeded();
    // Reveal's entrance (opacity + translate/scale, --dur-focal plus stagger)
    // is a CSS transition on wall-clock time, which the paused JS clock
    // doesn't hold: let it settle so it can't be mistaken for a size change.
    await page.waitForTimeout(1_000);
    const boxBefore = await size(block);

    await page.evaluate(() => {
      (window as unknown as { __shift: number }).__shift = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as (PerformanceEntry & { value: number })[]) {
          (window as unknown as { __shift: number }).__shift += entry.value;
        }
      }).observe({ type: "layout-shift" });
    });

    // Step the paused clock until the first frame lands.
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return counter.textContent();
      })
      .not.toBe(ZERO);

    // Mid-count: the overlay shows an intermediate number, screen readers
    // still get only the final value, and the box hasn't changed size.
    const midText = (await counter.textContent()) ?? "";
    expect(midText).not.toBe("");
    expect(midText).not.toBe(FINAL);
    const aria = await block.ariaSnapshot();
    expect(aria).toContain(FINAL);
    expect(aria).not.toContain(midText);
    expect(await size(block)).toEqual(boxBefore);

    await page.clock.runFor(1_000);
    await expect(value).not.toHaveAttribute("data-counting");
    await expect(counter).toHaveText("");
    expect(await size(block)).toEqual(boxBefore);

    const shift = await page.evaluate(() => (window as unknown as { __shift: number }).__shift);
    expect(shift).toBeLessThanOrEqual(0.05);
  });

  test("under prefers-reduced-motion nothing counts: every stat shows its final value", async ({
    page,
  }, testInfo) => {
    test.skip(
      testInfo.project.name !== "reduced-motion",
      "only meaningful under the reduced-motion project"
    );
    await page.goto("/");
    const block = statBlock(page);
    await block.scrollIntoViewIfNeeded();
    await page.clock.runFor(1_000);

    await expect(page.locator("[data-stat-value][data-counting]")).toHaveCount(0);
    await expect(block.locator("[data-stat-final]")).toHaveText(FINAL);
    expect(await effectiveOpacity(page, "[data-stat-final]", 0)).toBe(1);
  });
});

// Plain Playwright test, not the fixtures one: its fake clock is an init
// script, and nothing runs with JavaScript off.
base.describe("stats — without JavaScript", () => {
  base.use({ javaScriptEnabled: false });

  base("every stat shows its real value, visibly, and nothing counts", async ({ page }) => {
    await page.goto("/");

    const finals = page.locator("[data-stat-final]");
    expect(await finals.allTextContents()).toEqual(EXPECTED);

    for (let i = 0; i < EXPECTED.length; i++) {
      expect(
        await effectiveOpacity(page, "[data-stat-final]", i),
        `stat "${EXPECTED[i]}" is not visible without JS`
      ).toBe(1);
    }
    await expect(page.locator("[data-stat-value][data-counting]")).toHaveCount(0);
  });
});
