import { test, expect, type Page } from "./fixtures";

// WCAG 2.2.2 (Pause, Stop, Hide) for the digest carousel: its 7s
// auto-advance needs a pause that a keyboard user and a touch user can both
// reach, and that holds after focus or the pointer leaves the carousel.
//
// Assertions read the active slide (the one article that isn't
// aria-hidden), not getByText("0N / 08"): every slide sits in the DOM side
// by side and Playwright counts overflow-clipped text as visible, so a
// text match alone can't tell which slide is showing.

const AUTO_ADVANCE_MS = 7000;

const carousel = (page: Page) =>
  page.getByRole("region", { name: /Morning digest/ });
const activeSlide = (page: Page) =>
  carousel(page).locator('article[aria-hidden="false"]');
const pauseButton = (page: Page) =>
  carousel(page).getByRole("button", { name: "Pause digest auto-advance" });
const resumeButton = (page: Page) =>
  carousel(page).getByRole("button", { name: "Resume digest auto-advance" });

test.describe("digest carousel pause (WCAG 2.2.2)", () => {
  test.beforeEach(async ({ page }, testInfo) => {
    test.skip(
      testInfo.project.name === "reduced-motion",
      "nothing auto-advances under reduced motion; the toggle is hidden there",
    );
    await page.goto("/");
    await carousel(page).scrollIntoViewIfNeeded();
    await expect(carousel(page)).toBeInViewport();
    await expect(activeSlide(page)).toContainText("01 / 08");
  });

  test("keyboard: the toggle stops auto-advance, holds after blur, and resumes", async ({
    page,
  }) => {
    await pauseButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(resumeButton(page)).toBeFocused();

    // Focus leaves the carousel entirely: the transient focus-pause is
    // released, the explicit stop must still hold.
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.clock.runFor(AUTO_ADVANCE_MS * 2);
    await expect(activeSlide(page)).toContainText("01 / 08");

    await resumeButton(page).focus();
    await page.keyboard.press("Space");
    await expect(pauseButton(page)).toBeFocused();
    await page.clock.runFor(AUTO_ADVANCE_MS);
    await expect(activeSlide(page)).toContainText("02 / 08");
  });

  test("touch: tapping the toggle stops auto-advance, holds, and resumes", async ({ page }, testInfo) => {
    test.skip(!testInfo.project.use.hasTouch, "touch-only check");
    await pauseButton(page).tap();
    await expect(resumeButton(page)).toBeVisible();

    // Tap somewhere non-interactive so focus leaves the toggle: the stop
    // must hold on its own, not ride on a focus-pause.
    await activeSlide(page).locator("p").tap();
    await expect(resumeButton(page)).not.toBeFocused();
    await page.clock.runFor(AUTO_ADVANCE_MS * 2);
    await expect(activeSlide(page)).toContainText("01 / 08");

    // Positive control: resuming by tap brings auto-advance back.
    await resumeButton(page).tap();
    await page.clock.runFor(AUTO_ADVANCE_MS);
    await expect(activeSlide(page)).toContainText("02 / 08");
  });
});

test("digest carousel: the pause toggle is hidden under reduced motion", async ({ page }) => {
  // Nothing auto-advances under prefers-reduced-motion: reduce, so there's
  // nothing for 2.2.2 to pause and the toggle would control nothing.
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await carousel(page).scrollIntoViewIfNeeded();
  await expect(
    carousel(page).getByRole("button", { name: /digest auto-advance/ }),
  ).toBeHidden();
  await expect(
    carousel(page).getByRole("button", { name: "Next digest item" }),
  ).toBeVisible();
});
