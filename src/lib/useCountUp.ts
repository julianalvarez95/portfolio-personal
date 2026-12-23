"use client";

import { useEffect, useRef, type RefObject } from "react";

const NUMBER_PATTERN = /\d[\d,]*\.?\d*/g;

type Segment =
  | { type: "text"; value: string }
  | { type: "number"; target: number; hasComma: boolean; decimals: number };

function parseSegments(value: string): Segment[] {
  const segments: Segment[] = [];
  let lastIndex = 0;

  for (const match of value.matchAll(NUMBER_PATTERN)) {
    const index = match.index ?? 0;
    if (index > lastIndex) {
      segments.push({ type: "text", value: value.slice(lastIndex, index) });
    }
    const raw = match[0];
    const numeric = parseFloat(raw.replace(/,/g, ""));
    segments.push({
      type: "number",
      target: numeric,
      hasComma: raw.includes(","),
      decimals: raw.includes(".") ? raw.split(".")[1].length : 0,
    });
    lastIndex = index + raw.length;
  }

  if (lastIndex < value.length) {
    segments.push({ type: "text", value: value.slice(lastIndex) });
  }

  return segments;
}

function formatNumber(n: number, hasComma: boolean, decimals: number): string {
  const fixed = decimals > 0 ? n.toFixed(decimals) : Math.round(n).toString();
  if (!hasComma) return fixed;
  const [intPart, decPart] = fixed.split(".");
  const withCommas = Number(intPart).toLocaleString("en-US");
  return decPart ? `${withCommas}.${decPart}` : withCommas;
}

function render(segments: Segment[], progress: number): string {
  return segments
    .map((s) =>
      s.type === "text" ? s.value : formatNumber(s.target * progress, s.hasComma, s.decimals)
    )
    .join("");
}

/** The zero-progress render of a stat string — the counter's first frame. */
export function renderCountUpInitial(value: string): string {
  return render(parseSegments(value), 0);
}

function isOnScreen(el: HTMLElement): boolean {
  const rect = el.getBoundingClientRect();
  return (
    rect.bottom > 0 &&
    rect.right > 0 &&
    rect.top < window.innerHeight &&
    rect.left < window.innerWidth
  );
}

/**
 * Animates the numeric portions of a stat string (e.g. "94%", "566K+",
 * "38%→80%+") from 0 to their target while leaving surrounding text intact.
 *
 * The final value is what the server renders and what stays in the
 * accessibility tree: `rootRef` holds it as real text, and the count-up runs
 * in `counterRef`, an aria-hidden overlay laid over it. While counting,
 * `rootRef` carries `data-counting`, which StatBlock's CSS uses to fade the
 * final text out (opacity only, so it keeps sizing the box: no layout
 * shift) and show the overlay. Without JS none of this runs, so a crawler,
 * a share preview or a no-JS visitor reads the real number.
 *
 * Only stats that are off screen when the page hydrates are rewound to 0,
 * and they count up the first time `active` turns true. A stat already on
 * screen keeps its final value: rewinding a number the visitor is reading
 * would be a visible flash. prefers-reduced-motion skips the count-up.
 *
 * Writes straight to the DOM instead of `setState`: the page mounts 10+
 * StatBlocks, and a re-render per animation frame competing with
 * motion.dev for the main thread is how a StatBlock janks.
 */
export function useCountUp<T extends HTMLElement, C extends HTMLElement>(
  rootRef: RefObject<T | null>,
  counterRef: RefObject<C | null>,
  value: string,
  active: boolean,
  duration = 900
): void {
  const primedRef = useRef(false);
  const startedRef = useRef(false);

  useEffect(() => {
    if (!rootRef.current || !counterRef.current || primedRef.current) return;

    const segments = parseSegments(value);
    if (segments.every((s) => s.type === "text")) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    if (isOnScreen(rootRef.current)) return;

    counterRef.current.textContent = render(segments, 0);
    rootRef.current.setAttribute("data-counting", "");
    primedRef.current = true;
  }, [value, rootRef, counterRef]);

  useEffect(() => {
    if (!active || !primedRef.current || startedRef.current) return;
    const rootEl = rootRef.current;
    const counterEl = counterRef.current;
    if (!rootEl || !counterEl) return;
    startedRef.current = true;

    const segments = parseSegments(value);
    const start = performance.now();
    let frame = 0;
    let finished = false;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      if (progress < 1) {
        counterEl.textContent = render(segments, eased);
        frame = requestAnimationFrame(tick);
        return;
      }
      finished = true;
      rootEl.removeAttribute("data-counting");
      counterEl.textContent = "";
    };

    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      // Unmounted (or re-run) mid-count: allow a later run to finish it.
      if (!finished) startedRef.current = false;
    };
  }, [active, duration, rootRef, counterRef, value]);
}
