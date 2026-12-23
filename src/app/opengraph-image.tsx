import { ImageResponse } from "next/og";
import { site } from "@/data/site";

// Share preview for WhatsApp, LinkedIn, Slack and X. Uses ImageResponse's
// built-in font: the site's own fonts ship as woff2, which ImageResponse
// can't read. Colors are Tier 1 values from tokens.css, hardcoded because
// this route has no access to CSS custom properties: --neutral-1 (ground),
// --neutral-6 (rules), --neutral-11/12 (text), --accent-10 (accent).
export const alt = `${site.name} — ${site.role}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const GRID = 48;

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 72,
          backgroundColor: "#0a2645",
          backgroundImage:
            "linear-gradient(#3f6e98 1px, transparent 1px), linear-gradient(90deg, #3f6e98 1px, transparent 1px)",
          backgroundSize: `${GRID}px ${GRID}px`,
          color: "#f4f8fc",
        }}
      >
        <div style={{ display: "flex", width: 96, height: 8, backgroundColor: "#ef6c34" }} />
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 96, fontWeight: 700, letterSpacing: "-0.02em" }}>
            {site.name}
          </div>
          <div style={{ display: "flex", marginTop: 16, fontSize: 40, color: "#d9e7f2" }}>
            {site.role}
          </div>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: "#d9e7f2", maxWidth: 1000 }}>
          {site.tagline}
        </div>
      </div>
    ),
    { ...size }
  );
}
