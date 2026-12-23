import type { Digest, FeedState } from "./digest";

/**
 * Deterministic inputs for the three badge states, shared by the gated
 * fixture route (src/app/e2e-fixtures/digest-feed/[state]) and
 * e2e/digest-status.spec.ts. The home page can only show `simulated` in
 * tests (DIGEST_READ_SECRET is empty there), so `live` and `stale` are
 * rendered from here against a fixed clock instead of the network.
 */
export const FIXTURE_NOW = new Date("2026-12-23T12:00:00Z");

function digest(generatedAt: string, headline: string): Digest {
  return {
    generatedAt,
    items: [
      {
        headline,
        summary: "Fixture item for the digest feed tests.",
        source: "Fixture",
        url: "https://example.com/",
      },
    ],
  };
}

export const DIGEST_FIXTURES = {
  // Newest digest 3 h before FIXTURE_NOW.
  live: {
    live: true,
    digests: [
      digest("2026-12-23T09:00:00Z", "Fixture: this morning's digest"),
      digest("2026-12-22T09:00:00Z", "Fixture: yesterday's digest"),
    ],
  },
  // Real feed that stopped on Nov 1, as production did: 52 days and 3 h
  // before FIXTURE_NOW. Listed oldest first on purpose, to prove the newest
  // digest is found by date, not by position.
  stale: {
    live: true,
    digests: [
      digest("2026-10-31T09:00:00Z", "Fixture: the day before the last run"),
      digest("2026-11-01T09:00:00Z", "Fixture: the last run"),
    ],
  },
  // The fallback: dated yesterday, so only the source makes it "simulated".
  simulated: {
    live: false,
    digests: [digest("2026-12-22T09:00:00Z", "Fixture: synthetic digest")],
  },
} satisfies Record<FeedState, { live: boolean; digests: Digest[] }>;

export const FIXTURE_STATES = Object.keys(DIGEST_FIXTURES) as FeedState[];
