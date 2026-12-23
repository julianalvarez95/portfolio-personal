export type DigestItem = {
  headline: string;
  summary: string;
  source: string;
  url: string;
};

export type Digest = {
  generatedAt: string;
  items: DigestItem[];
};

export type DigestSlide = DigestItem & {
  generatedAt: string;
};

const DIGEST_AGENT_URL = "https://digest-agent.vercel.app/digests";

/**
 * Fallback content, shown until `digest-agent` has accumulated real digests
 * from homelab-gitops' morning-digest CronJob (that patch is separate from
 * this repo). Newest first, capped at 3 — mirrors digest-agent's retention
 * window. Once real digests exist, `getDigests` prefers them automatically.
 */
const MOCK_DIGESTS: Digest[] = [
  {
    generatedAt: "2026-08-06T09:00:00Z",
    items: [
      {
        headline: "k3s 1.31 ships in-place node upgrades for single-node clusters",
        summary:
          "Reduces the downtime window for homelab-scale clusters running on a single node with no failover.",
        source: "Kubernetes Blog",
        url: "https://kubernetes.io/blog/",
      },
      {
        headline: "ArgoCD adds native drift-detection webhooks",
        summary:
          "Self-heal loops can now react to out-of-band changes in seconds instead of polling on an interval.",
        source: "CNCF",
        url: "https://argo-cd.readthedocs.io/",
      },
      {
        headline: "VictoriaMetrics cuts default retention overhead for single-node setups",
        summary:
          "New storage engine defaults trim disk usage for low-cardinality homelab deployments.",
        source: "VictoriaMetrics",
        url: "https://victoriametrics.com/blog/",
      },
    ],
  },
  {
    generatedAt: "2026-08-05T09:00:00Z",
    items: [
      {
        headline: "Tailscale Funnel adds per-route access rules",
        summary:
          "Lets self-hosters expose a single read-only endpoint without opening the rest of the tailnet.",
        source: "Tailscale",
        url: "https://tailscale.com/blog/",
      },
      {
        headline: "Pi-hole 6 stabilizes its REST API",
        summary:
          "Cleaner scripting surface for homelab dashboards that poll DNS-blocking stats.",
        source: "Pi-hole",
        url: "https://pi-hole.net/",
      },
    ],
  },
  {
    generatedAt: "2026-08-04T09:00:00Z",
    items: [
      {
        headline: "OpenAI API adds stricter per-key spend caps",
        summary:
          "Useful for CronJob-based agents that must fail closed rather than run up an unbounded bill.",
        source: "OpenAI",
        url: "https://platform.openai.com/docs/",
      },
      {
        headline: "Debian 13 point release improves low-RAM install defaults",
        summary:
          "Relevant for repurposed hardware running a single-node cluster with no memory to spare.",
        source: "Debian",
        url: "https://www.debian.org/News/",
      },
      {
        headline: "Phoenix tracing adds cost-per-span for LLM calls",
        summary:
          "Makes it possible to see exactly which agent run drove a spike in API spend.",
        source: "Arize Phoenix",
        url: "https://phoenix.arize.com/",
      },
    ],
  },
];

export type FeedState = "live" | "stale" | "simulated";

export type FeedStatus = {
  state: FeedState;
  /** generatedAt of the newest digest, or null when there are none. */
  newestGeneratedAt: string | null;
  /** Whole hours since the newest digest, or null when there are none. */
  ageHours: number | null;
};

/**
 * `live: false` means MOCK_DIGESTS shipped — synthetic content written to
 * closely resemble the real agent's output. `live: true` only means the
 * fetch reached digest-agent; whether that output is still current is
 * `status.state` (see getFeedStatus). The primary visitor is a technical
 * hiring manager inclined to verify, so the UI must label every degraded
 * state honestly instead of presenting it as "Live" (see PRODUCT.md's
 * Capabilities and Constraints and principle 5).
 */
export type DigestResult = { digests: Digest[]; live: boolean; status: FeedStatus };

/** The CronJob runs daily; past this, the feed has stopped, not paused. */
export const STALE_AFTER_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;

function newestDigestTime(digests: Digest[]): number | null {
  let newest: number | null = null;
  for (const digest of digests) {
    const t = Date.parse(digest.generatedAt);
    if (!Number.isNaN(t) && (newest === null || t > newest)) newest = t;
  }
  return newest;
}

/**
 * Three states, decided in this order:
 * - simulated: the fallback MOCK_DIGESTS shipped, whatever their dates say.
 * - stale: the real feed answered, but its newest digest is more than
 *   STALE_AFTER_HOURS old (or it has no datable digest at all).
 * - live: the real feed answered with a digest from the last 48 h.
 * Doesn't assume digest-agent returns newest first.
 */
export function getFeedStatus(digests: Digest[], live: boolean, now: Date): FeedStatus {
  const newest = newestDigestTime(digests);
  const ageMs = newest === null ? null : Math.max(0, now.getTime() - newest);
  const ageHours = ageMs === null ? null : Math.floor(ageMs / HOUR_MS);
  const newestGeneratedAt = newest === null ? null : new Date(newest).toISOString();

  let state: FeedState;
  if (!live) state = "simulated";
  else if (ageMs === null || ageMs > STALE_AFTER_HOURS * HOUR_MS) state = "stale";
  else state = "live";

  return { state, newestGeneratedAt, ageHours };
}

function lastRunPhrase(status: FeedStatus): string {
  if (status.ageHours === null) return "last run unknown";
  const days = Math.floor(status.ageHours / 24);
  return `last run ${days} ${days === 1 ? "day" : "days"} ago`;
}

/** Visible text of the Lab badge. */
export function feedStatusLabel(status: FeedStatus): string {
  switch (status.state) {
    case "live":
      return "Live";
    case "simulated":
      return "Simulated feed";
    case "stale": {
      const phrase = lastRunPhrase(status);
      return phrase.charAt(0).toUpperCase() + phrase.slice(1);
    }
  }
}

/** Accessible name of the digest carousel, so it never claims more than the badge. */
export function carouselAriaLabel(status: FeedStatus): string {
  switch (status.state) {
    case "live":
      return "Morning digest — live output from homelab-gitops";
    case "simulated":
      return "Morning digest — simulated feed, not real agent output";
    case "stale":
      return `Morning digest — output from homelab-gitops, ${lastRunPhrase(status)}`;
  }
}

/**
 * Properties of the server-side `digest_feed_requested` event. `live` keeps
 * its original meaning (the real feed answered) so existing insights don't
 * shift; `feed_state` and `newest_digest_age_hours` say whether it was current.
 */
export function digestFeedEventProperties(result: DigestResult) {
  return {
    live: result.live,
    feed_state: result.status.state,
    newest_digest_age_hours: result.status.ageHours,
    digest_count: result.digests.length,
  };
}

export async function getDigests(now: Date = new Date()): Promise<DigestResult> {
  const secret = process.env.DIGEST_READ_SECRET;
  if (secret) {
    try {
      const res = await fetch(DIGEST_AGENT_URL, {
        headers: { "X-Digest-Secret": secret },
        cache: "no-store",
      });
      if (res.ok) {
        const data = (await res.json()) as { digests?: Digest[] };
        if (data.digests && data.digests.length > 0) {
          return {
            digests: data.digests,
            live: true,
            status: getFeedStatus(data.digests, true, now),
          };
        }
      }
    } catch {
      // digest-agent unreachable — fall through to the mock below.
    }
  }
  return {
    digests: MOCK_DIGESTS,
    live: false,
    status: getFeedStatus(MOCK_DIGESTS, false, now),
  };
}

export function flattenDigests(digests: Digest[]): DigestSlide[] {
  return digests.flatMap((digest) =>
    digest.items.map((item) => ({ ...item, generatedAt: digest.generatedAt }))
  );
}
