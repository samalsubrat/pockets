"use client";

import { motion } from "framer-motion";
import { toneFor } from "@/lib/stats";
import { cn } from "@/lib/utils";

/**
 * Spent-vs-budget bar: green < 80%, amber 80–100%, coral > 100%.
 * `pace` (0–1) draws a marker for where an even pace would be today.
 */
export function BudgetBar({
  spent,
  budget,
  pace,
  size = "md",
  mode = "budget",
  className,
}: {
  spent: number;
  budget: number;
  pace?: number;
  size?: "sm" | "md";
  mode?: "budget" | "goal";
  className?: string;
}) {
  const ratio = budget > 0 ? spent / budget : 0;
  const tone = mode === "goal" ? "good" : toneFor(spent, budget);
  const color = tone === "over" ? "bg-coral" : tone === "warn" ? "bg-amber" : "bg-primary";
  const label =
    mode === "goal"
      ? `${Math.round(ratio * 100)}% of goal`
      : `${Math.round(ratio * 100)}% of budget used${tone === "over" ? " — over budget" : tone === "warn" ? " — nearly there" : ""}`;
  return (
    <div
      className={cn("relative w-full rounded-full bg-muted", size === "sm" ? "h-1.5" : "h-2.5", className)}
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(ratio * 100))}
      aria-label={label}
      title={label}
    >
      <motion.div
        className={cn("h-full rounded-full", color)}
        initial={{ width: 0 }}
        animate={{ width: `${Math.min(100, ratio * 100)}%` }}
        transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
      />
      {pace !== undefined && pace > 0 && pace < 1 && (
        <span
          className="absolute -top-1 h-[calc(100%+8px)] w-0.5 rounded-full bg-foreground/40"
          style={{ left: `${pace * 100}%` }}
          aria-hidden
        />
      )}
    </div>
  );
}
