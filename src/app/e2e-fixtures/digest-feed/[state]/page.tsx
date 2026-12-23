import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DigestFeed } from "@/components/DigestFeed";
import { getFeedStatus } from "@/lib/digest";
import { DIGEST_FIXTURES, FIXTURE_NOW, FIXTURE_STATES } from "@/lib/digest-fixtures";

// Test-only route: renders the Lab's digest feed (badge + carousel) for one
// fixture state so Playwright can check live, stale and simulated without a
// network or a real clock. It only exists when the build runs with
// E2E_FIXTURES=1 (playwright.config.ts sets it); every other build,
// production included, prerenders these paths as 404.
const enabled = process.env.E2E_FIXTURES === "1";

export const dynamicParams = false;

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export function generateStaticParams() {
  return FIXTURE_STATES.map((state) => ({ state }));
}

export default async function DigestFeedFixturePage({
  params,
}: {
  params: Promise<{ state: string }>;
}) {
  if (!enabled) notFound();

  const { state } = await params;
  const fixture = FIXTURE_STATES.find((s) => s === state);
  if (!fixture) notFound();

  const { digests, live } = DIGEST_FIXTURES[fixture];
  const status = getFeedStatus(digests, live, FIXTURE_NOW);

  return (
    <main>
      <section id="lab" className="section">
        <div className="container">
          <DigestFeed digests={digests} status={status} />
        </div>
      </section>
    </main>
  );
}
