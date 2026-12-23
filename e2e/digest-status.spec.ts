import { test, expect, type Page } from "./fixtures";
import {
  STALE_AFTER_HOURS,
  carouselAriaLabel,
  digestFeedEventProperties,
  feedStatusLabel,
  getFeedStatus,
  type Digest,
  type FeedState,
} from "../src/lib/digest";
import { DIGEST_FIXTURES, FIXTURE_NOW } from "../src/lib/digest-fixtures";

// Issue #4: the Lab badge said "Live" whenever digest-agent answered, even
// with a newest digest from Nov 1. Three states now, each driven by a
// fixture in src/lib/digest-fixtures.ts and a fixed clock (FIXTURE_NOW,
// passed in server-side), never by the network or the wall clock.

const HOUR_MS = 60 * 60 * 1000;

const fixtureStatus = (state: FeedState) =>
  getFeedStatus(DIGEST_FIXTURES[state].digests, DIGEST_FIXTURES[state].live, FIXTURE_NOW);

const EXPECTED: Record<FeedState, { badge: string; carousel: string }> = {
  live: {
    badge: "Live",
    carousel: "Morning digest — live output from homelab-gitops",
  },
  stale: {
    badge: "Last run 52 days ago",
    carousel: "Morning digest — output from homelab-gitops, last run 52 days ago",
  },
  simulated: {
    badge: "Simulated feed",
    carousel: "Morning digest — simulated feed, not real agent output",
  },
};

const badge = (page: Page) => page.locator("#lab [data-feed-state]");

test.describe("feed status logic", () => {
  test("classifies the three fixtures", () => {
    expect(fixtureStatus("live")).toEqual({
      state: "live",
      newestGeneratedAt: "2026-12-23T09:00:00.000Z",
      ageHours: 3,
    });
    expect(fixtureStatus("stale")).toEqual({
      state: "stale",
      newestGeneratedAt: "2026-11-01T09:00:00.000Z",
      ageHours: 52 * 24 + 3,
    });
    expect(fixtureStatus("simulated").state).toBe("simulated");
  });

  test("stale means more than 48 h, not 48 h exactly", () => {
    const at = (msBeforeNow: number): Digest[] => [
      {
        generatedAt: new Date(FIXTURE_NOW.getTime() - msBeforeNow).toISOString(),
        items: [],
      },
    ];
    expect(getFeedStatus(at(STALE_AFTER_HOURS * HOUR_MS), true, FIXTURE_NOW).state).toBe("live");
    expect(getFeedStatus(at(STALE_AFTER_HOURS * HOUR_MS + 60_000), true, FIXTURE_NOW).state).toBe(
      "stale"
    );
  });

  test("a fresh simulated feed is still simulated, never live", () => {
    expect(getFeedStatus(DIGEST_FIXTURES.live.digests, false, FIXTURE_NOW).state).toBe("simulated");
  });

  test("a real feed with no datable digest is stale, not live", () => {
    const status = getFeedStatus([{ generatedAt: "not a date", items: [] }], true, FIXTURE_NOW);
    expect(status).toEqual({ state: "stale", newestGeneratedAt: null, ageHours: null });
    expect(feedStatusLabel(status)).not.toBe("Live");
  });

  test("labels match the badge and carousel text for each state", () => {
    for (const state of ["live", "stale", "simulated"] as const) {
      expect(feedStatusLabel(fixtureStatus(state))).toBe(EXPECTED[state].badge);
      expect(carouselAriaLabel(fixtureStatus(state))).toBe(EXPECTED[state].carousel);
    }
  });

  test("digest_feed_requested carries the newest digest's age", () => {
    const { digests, live } = DIGEST_FIXTURES.stale;
    expect(
      digestFeedEventProperties({ digests, live, status: fixtureStatus("stale") })
    ).toEqual({
      live: true,
      feed_state: "stale",
      newest_digest_age_hours: 52 * 24 + 3,
      digest_count: 2,
    });
    const fresh = DIGEST_FIXTURES.live;
    expect(
      digestFeedEventProperties({ ...fresh, status: fixtureStatus("live") })
    ).toMatchObject({ feed_state: "live", newest_digest_age_hours: 3 });
  });
});

test.describe("Lab badge, rendered per state", () => {
  for (const state of ["live", "stale", "simulated"] as const) {
    test(`${state}: badge text and carousel name agree`, async ({ page }) => {
      await page.goto(`/e2e-fixtures/digest-feed/${state}`);
      await expect(badge(page)).toHaveAttribute("data-feed-state", state);
      await expect(badge(page)).toHaveText(EXPECTED[state].badge);
      await expect(
        page.getByRole("region", { name: EXPECTED[state].carousel, exact: true })
      ).toBeVisible();
    });
  }

  test("stale reads as held (brass), and as real (round dot), not as live or simulated", async ({
    page,
  }) => {
    const look = async (state: FeedState) => {
      await page.goto(`/e2e-fixtures/digest-feed/${state}`);
      return badge(page).evaluate((tag) => {
        const dot = tag.querySelector("[aria-hidden='true']") as HTMLElement;
        const d = getComputedStyle(dot);
        return {
          color: getComputedStyle(tag).color,
          dotRadius: d.borderTopLeftRadius,
          dotBorderStyle: d.borderTopStyle,
          dotBackground: d.backgroundColor,
        };
      });
    };
    const live = await look("live");
    const stale = await look("stale");
    const simulated = await look("simulated");

    expect(stale.color).not.toBe(live.color);
    expect(stale.color).toBe(simulated.color);
    expect(stale.dotRadius).toBe(live.dotRadius);
    expect(stale.dotBorderStyle).not.toBe("dashed");
    expect(simulated.dotBorderStyle).toBe("dashed");
    expect(stale.dotBackground).not.toBe(live.dotBackground);
  });
});

test.describe("home page Lab (simulated in tests)", () => {
  test("badge and carousel both say simulated, nothing claims live", async ({ page }) => {
    await page.goto("/");
    await expect(badge(page)).toHaveAttribute("data-feed-state", "simulated");
    await expect(badge(page)).toHaveText(EXPECTED.simulated.badge);
    await expect(
      page.getByRole("region", { name: EXPECTED.simulated.carousel, exact: true })
    ).toBeAttached();
    await expect(
      page.getByRole("region", { name: EXPECTED.live.carousel, exact: true })
    ).toHaveCount(0);
  });

  test("the state is in the server HTML, not only after hydration", async ({ request }) => {
    const html = await (await request.get("/")).text();
    expect(html).toContain('data-feed-state="simulated"');
    expect(html).toContain(`aria-label="${EXPECTED.simulated.carousel}"`);
  });
});
