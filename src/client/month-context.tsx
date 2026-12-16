"use client";

import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { getPeriod, shiftMonthKey } from "@/lib/dates";
import type { MonthKey } from "@/lib/types";
import { usePeriodInfo } from "./queries";

const Ctx = createContext<{ selected: MonthKey | null; setSelected: (k: MonthKey | null) => void } | null>(null);

/** The month being viewed, shared across Dashboard / Budgets / Insights / Investments. */
export function MonthProvider({ children }: { children: ReactNode }) {
  const [selected, setSelected] = useState<MonthKey | null>(null);
  return <Ctx value={{ selected, setSelected }}>{children}</Ctx>;
}

export function useMonth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useMonth must be used inside MonthProvider");
  const { currentKey, resetDay, today } = usePeriodInfo();
  const key = ctx.selected && ctx.selected <= currentKey ? ctx.selected : currentKey;
  const { setSelected } = ctx;
  const shift = useCallback(
    (n: number) => {
      const next = shiftMonthKey(key, n);
      setSelected(next >= currentKey ? null : next);
    },
    [key, currentKey, setSelected],
  );
  return {
    key,
    period: getPeriod(key, resetDay),
    isCurrent: key === currentKey,
    currentKey,
    resetDay,
    today,
    shift,
    reset: () => setSelected(null),
  };
}
