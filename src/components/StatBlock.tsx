"use client";

import { useRef } from "react";
import { useInView } from "@/lib/useInView";
import { useCountUp } from "@/lib/useCountUp";
import { useProximity } from "@/lib/useProximity";
import styles from "./StatBlock.module.css";

const PROXIMITY_PX = 30;

export function StatBlock({
  value,
  label,
  accent,
  variant,
}: {
  value: string;
  label: string;
  accent?: boolean;
  /**
   * Distinct blueprint-native readouts sharing one animated core
   * (count-up, proximity-driven accent) instead of one template repeated
   * verbatim per section: `ledger` (Now's inline dimension-line strip),
   * `plate` (CaseStudy's stamped spec panel), `bracket` (Lab's
   * instrument-gauge readout). Required, not defaulted — a call site
   * that doesn't choose one is exactly how the banned generic template
   * creeps back in.
   */
  variant: "ledger" | "plate" | "bracket";
}) {
  const { ref: inViewRef, inView } = useInView<HTMLDivElement>();
  const proximityRef = useProximity<HTMLDivElement>(PROXIMITY_PX);
  const valueRef = useRef<HTMLSpanElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  useCountUp(valueRef, counterRef, value, inView);

  const setRefs = (el: HTMLDivElement | null) => {
    inViewRef.current = el;
    proximityRef.current = el;
  };

  const classes = [styles.block, styles[variant]].filter(Boolean).join(" ");
  const valueClasses = [styles.value, accent ? styles.accent : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={setRefs} className={classes} data-stat="">
      {/*
        The final value is real text, rendered on the server and kept in the
        accessibility tree. The count-up runs in the aria-hidden overlay on
        top of it (see useCountUp), so screen readers never hear the
        intermediate numbers.
      */}
      <span ref={valueRef} className={valueClasses} data-stat-value="">
        <span className={styles.final} data-stat-final="">
          {value}
        </span>
        <span
          ref={counterRef}
          className={styles.counter}
          data-stat-counter=""
          aria-hidden="true"
        />
      </span>
      <span className={styles.label}>{label}</span>
    </div>
  );
}
