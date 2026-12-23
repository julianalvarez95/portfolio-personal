"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import posthog from "posthog-js";
import { useInView } from "@/lib/useInView";
import { formatDigestDate } from "@/lib/format";
import type { DigestSlide } from "@/lib/digest";
import styles from "./MorningDigestCarousel.module.css";

const AUTO_ADVANCE_MS = 7000;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onChange: () => void) {
  const mql = window.matchMedia?.(REDUCED_MOTION_QUERY);
  mql?.addEventListener("change", onChange);
  return () => mql?.removeEventListener("change", onChange);
}

function getReducedMotion() {
  return window.matchMedia?.(REDUCED_MOTION_QUERY).matches ?? false;
}

export function MorningDigestCarousel({
  slides,
  ariaLabel,
}: {
  slides: DigestSlide[];
  /** Must match the Lab badge's state: live, stale or simulated. */
  ariaLabel: string;
}) {
  const { ref, inView } = useInView<HTMLDivElement>({ threshold: 0.3 });
  const [index, setIndex] = useState(0);
  // Two separate holds on auto-advance. `paused` is transient: hover or
  // focus inside the carousel, released on leave/blur. `stopped` is the
  // rotation toggle's explicit, persistent state (WCAG 2.2.2): it holds
  // across leave/blur and is the only pause a touch user can reach, since
  // touch has no hover.
  const [paused, setPaused] = useState(false);
  const [stopped, setStopped] = useState(false);
  // Read live, not once at mount: the CSS that hides the pause toggle under
  // reduced motion reacts live too, and the two must agree, or turning the
  // setting on mid-visit would hide the toggle while slides keep moving.
  const reduceMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotion,
    () => false
  );

  useEffect(() => {
    if (
      !inView ||
      paused ||
      stopped ||
      reduceMotion ||
      slides.length <= 1
    )
      return;
    const id = setInterval(() => {
      setIndex((i) => (i + 1) % slides.length);
    }, AUTO_ADVANCE_MS);
    return () => clearInterval(id);
  }, [inView, paused, stopped, reduceMotion, slides.length]);

  const goTo = useCallback(
    (next: number, direction: "prev" | "next") => {
      setIndex(((next % slides.length) + slides.length) % slides.length);
      posthog.capture("digest_carousel_navigated", { direction });
    },
    [slides.length]
  );

  if (slides.length === 0) return null;

  return (
    <div
      ref={ref}
      className={styles.carousel}
      // Mouse only: a touch tap fires compatibility enter events with no
      // matching leave until the next tap elsewhere, which would leave the
      // carousel stuck paused and make the toggle's "Resume" look broken.
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setPaused(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setPaused(false);
      }}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      role="region"
      aria-roledescription="carousel"
      aria-label={ariaLabel}
    >
      <div className={styles.viewport}>
        <div
          className={styles.track}
          style={{ transform: `translateX(-${index * 100}%)` }}
        >
          {slides.map((slide, i) => (
            <article
              className={styles.slide}
              key={`${slide.generatedAt}-${slide.headline}`}
              aria-hidden={i !== index}
            >
              <div className={styles.meta}>
                <span className={styles.index}>
                  {String(i + 1).padStart(2, "0")} / {String(slides.length).padStart(2, "0")}
                </span>
                <span className={styles.date}>
                  {formatDigestDate(slide.generatedAt)} · {slide.source}
                </span>
              </div>
              <h4 className={styles.headline}>{slide.headline}</h4>
              <p className={styles.summary}>{slide.summary}</p>
              <a
                className={styles.link}
                href={slide.url}
                target="_blank"
                rel="noreferrer"
                tabIndex={i === index ? 0 : -1}
                onClick={() =>
                  posthog.capture("digest_source_opened", {
                    source: slide.source,
                    slide_index: i,
                  })
                }
              >
                Read source ↗
              </a>
            </article>
          ))}
        </div>
      </div>

      <div className={styles.controls}>
        {/* Rotation control (WCAG 2.2.2), first of the carousel's controls;
            the active slide's source link comes before it in tab order.
            Hidden under prefers-reduced-motion (CSS): nothing auto-advances
            there, so there is nothing to pause. Focusing it doesn't count
            as the transient focus-pause, so "Resume" takes effect while
            focus is still on the button (unlike the APG pattern, where
            focus anywhere in the carousel stops rotation). */}
        <button
          type="button"
          className={`${styles.navButton} ${styles.rotationButton}`}
          onClick={() => setStopped((s) => !s)}
          onFocus={(e) => e.stopPropagation()}
          aria-label={
            stopped ? "Resume digest auto-advance" : "Pause digest auto-advance"
          }
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 10 10"
            aria-hidden="true"
            focusable="false"
          >
            {stopped ? (
              <path d="M2 1 L9 5 L2 9 Z" fill="currentColor" />
            ) : (
              <>
                <rect x="2" y="1" width="2" height="8" fill="currentColor" />
                <rect x="6" y="1" width="2" height="8" fill="currentColor" />
              </>
            )}
          </svg>
        </button>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => goTo(index - 1, "prev")}
          aria-label="Previous digest item"
        >
          ‹
        </button>
        <div
          className={styles.progress}
          data-draining={
            inView && !paused && !stopped && slides.length > 1
              ? ""
              : undefined
          }
        >
          {/* key={index} remounts the fill on every advance, restarting its
              CSS animation from empty — a continuous per-cycle drain instead
              of a per-slide snap, so the bar reads as still running right
              now instead of a static step function. */}
          <div key={index} className={styles.progressFill} />
        </div>
        <button
          type="button"
          className={styles.navButton}
          onClick={() => goTo(index + 1, "next")}
          aria-label="Next digest item"
        >
          ›
        </button>
      </div>
    </div>
  );
}
