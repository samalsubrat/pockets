"use client";

import { animate, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export function Money({
  value,
  className,
  sign,
  tone,
}: {
  value: number;
  className?: string;
  sign?: boolean;
  tone?: "auto" | "income" | "expense";
}) {
  const color =
    tone === "income"
      ? "text-success"
      : tone === "expense"
        ? "text-foreground"
        : tone === "auto"
          ? value < 0
            ? "text-coral"
            : ""
          : "";
  return <span className={cn("whitespace-nowrap", color, className)}>{formatMoney(value, { sign })}</span>;
}

/** Animated count-up for dashboard figures. */
export function CountUp({ value, className, duration = 0.9 }: { value: number; className?: string; duration?: number }) {
  const reduce = useReducedMotion();
  const [animated, setDisplay] = useState(0);
  const from = useRef(0);
  const display = reduce ? value : animated;
  useEffect(() => {
    if (reduce) return;
    const controls = animate(from.current, value, {
      duration,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setDisplay(Math.round(v)),
    });
    from.current = value;
    return () => controls.stop();
  }, [value, duration, reduce]);
  // Round to whole rupees while animating so paise don't flicker.
  const shown = display === value ? value : Math.round(display / 100) * 100;
  return (
    <span className={cn("whitespace-nowrap", className)} aria-label={formatMoney(value)}>
      {formatMoney(shown, { decimals: display === value ? "auto" : "never" })}
    </span>
  );
}

export function Delta({ value, invert = false, className }: { value: number | null; invert?: boolean; className?: string }) {
  if (value === null) return <span className={cn("text-xs text-muted-foreground", className)}>new</span>;
  const up = value > 0;
  const flat = Math.abs(value) < 0.005;
  const good = flat ? null : invert ? !up : up;
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        flat && "bg-muted text-muted-foreground",
        good === true && "bg-success-soft text-success",
        good === false && "bg-coral-soft text-coral",
        className,
      )}
    >
      {flat ? "±0%" : `${up ? "▲" : "▼"} ${Math.abs(Math.round(value * 100))}%`}
    </span>
  );
}
