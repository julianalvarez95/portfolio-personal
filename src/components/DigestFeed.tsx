import {
  carouselAriaLabel,
  feedStatusLabel,
  flattenDigests,
  type Digest,
  type FeedState,
  type FeedStatus,
} from "@/lib/digest";
import { MorningDigestCarousel } from "./MorningDigestCarousel";
import styles from "./Lab.module.css";

// Shape says real vs synthetic (round dot = the agent's own output, dashed
// square = MOCK_DIGESTS); color says current vs held (Assembly Orange only
// while the feed is live, Muted Brass once it is stale or simulated). See
// DESIGN.md's One Live Step and Reserve, Not Secondary rules.
const TAG_CLASS: Record<FeedState, string> = {
  live: styles.liveTag,
  stale: styles.staleTag,
  simulated: styles.simulatedTag,
};

const DOT_CLASS: Record<FeedState, string> = {
  live: styles.liveDot,
  stale: styles.staleDot,
  simulated: styles.simulatedDot,
};

export function DigestFeed({
  digests,
  status,
}: {
  digests: Digest[];
  status: FeedStatus;
}) {
  return (
    <>
      <div className={styles.digestHeader}>
        <h3 className={styles.project}>Morning digest</h3>
        <p className={styles.tagline}>
          Actual daily output from the morning-digest CronJob above, pulled
          in via a Vercel Eve agent.
        </p>
        <div className={styles.digestMeta}>
          <span className={TAG_CLASS[status.state]} data-feed-state={status.state}>
            <span className={DOT_CLASS[status.state]} aria-hidden="true" />
            {feedStatusLabel(status)}
          </span>
          <a className={styles.pipelineLink} href="#lab-diagram">
            ↑ View pipeline
          </a>
        </div>
      </div>
      <MorningDigestCarousel
        slides={flattenDigests(digests)}
        ariaLabel={carouselAriaLabel(status)}
      />
    </>
  );
}
