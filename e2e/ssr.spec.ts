import { test, expect } from "./fixtures";
import { site } from "../src/data/site";
import { caseStudies } from "../src/data/experience";
import { lab } from "../src/data/lab";

// Lab is an async server component fetching the digest at request time —
// wrapping the tree in <MotionProvider> (Fase E) must not force it client.
// A DOM query after hydration can't tell "was server-rendered" apart from
// "client-rendered fast enough to beat this assertion", so this checks the
// raw HTTP response body instead of the page.

test("Lab's digest headline is present in the raw HTML response, not just the hydrated DOM", async ({
  request,
  baseURL,
}) => {
  const response = await request.get(baseURL ?? "/");
  const body = await response.text();
  expect(body).toContain("k3s 1.31 ships in-place node upgrades for single-node clusters");
});

// Issue #5: StatBlock used to server-render the count-up's first frame
// ("0+", "$0M"), so a crawler, a share preview or anyone without JS read
// zeros. Every stat on the page has to arrive in the raw response with its
// real value, in page order: Now, then each case study, then Lab.
test("every stat's final value is in the raw HTML response, not its count-up start", async ({
  request,
  baseURL,
}) => {
  const response = await request.get(baseURL ?? "/");
  const body = await response.text();

  const expected = [
    ...site.metaStats.map((s) => s.value),
    ...caseStudies.flatMap((entry) => (entry.stats ?? []).map((s) => s.value)),
    ...lab.stats.map((s) => s.value),
  ];

  const rendered = Array.from(
    body.matchAll(/<span[^>]*data-stat-final=""[^>]*>([^<]*)<\/span>/g),
    (match) => decodeEntities(match[1])
  );

  expect(rendered).toEqual(expected);
  // Spelled out so a data edit can't silently empty the check above.
  for (const value of ["6+", "10", "8", "3"]) {
    expect(rendered).toContain(value);
  }
});

function decodeEntities(text: string): string {
  return text
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, "&");
}
