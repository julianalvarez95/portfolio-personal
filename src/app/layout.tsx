import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { fontDisplay, fontMono, fontStencil } from "./fonts";
import { site } from "@/data/site";
import { MotionProvider } from "@/components/motion/MotionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: `${site.name} — ${site.role}`,
  description: site.summary,
  // The project's production domain on Vercel (custom domain if one is set),
  // so share previews never point at a host that doesn't serve the site.
  metadataBase: new URL(
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://julianalvarez-portfolio.vercel.app"
  ),
  // Share previews (WhatsApp, LinkedIn) cut long text, so they carry the
  // one-line tagline; the full summary stays as the page description.
  openGraph: {
    title: `${site.name} — ${site.role}`,
    description: site.tagline,
    type: "profile",
  },
  twitter: {
    card: "summary_large_image",
    title: `${site.name} — ${site.role}`,
    description: site.tagline,
  },
};

// Next 16: themeColor lives on the `viewport` export, not `metadata`.
// Hardcoded, not read from tokens.css — this is a static export with no
// access to CSS custom properties. Mirrors --surface-page (Tier 1
// --neutral-1); update it here too whenever that value changes.
export const viewport: Viewport = {
  colorScheme: "dark",
  themeColor: "#0a2645",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${fontDisplay.variable} ${fontMono.variable} ${fontStencil.variable}`}
    >
      <body>
        {/*
          React has no public API for a bare top-level HTML comment node,
          so the direction contract below ships as the sole content of a
          zero-footprint first child — verify with `grep 48c86ba9` on the
          production build output, per Fase A.6.
        */}
        <div
          aria-hidden="true"
          style={{ display: "none" }}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `<!--
THESIS: A career built like real hardware, one committed step at a time — not narrated after the fact. Refuses the polished highlight-reel default and the near-black-plus-neon portfolio rut alike.
OWN-WORLD: Cyanotype blueprint ground (saturated Prussian blue), white ruled linework, brick-red/safety-orange marking the step being built now, muted brass for inventory held in reserve, oversized stencil step numerals on a visible module grid.
STORY: A technical hiring manager scrolls Julian's career as an assembly manual — each role clicks into a growing, ghosted structure behind it; the live digest is the one step that never finishes, still dropping new pieces right now.
FIRST VIEWPORT: A parts-inventory cover — name, role, tagline as box contents, the finished model's silhouette teased at the corner; CV and contact sit as the manual's permanent front-cover legend, never hidden.
FORM: EXPLODED VIEW — challenger chosen over the assigned SILKSCREEN direction (candidate 6/7), seed key 48c86ba9.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, and DESIGN.md
-->`,
          }}
        />
        <MotionProvider>{children}</MotionProvider>
        <Analytics />
      </body>
    </html>
  );
}
