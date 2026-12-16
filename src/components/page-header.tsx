"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useMonth } from "@/client/month-context";
import { monthLabel, periodRangeLabel } from "@/lib/dates";
import { cn } from "@/lib/utils";

export function PageHeader({
  title,
  subtitle,
  actions,
  className,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("flex items-end justify-between gap-3 pb-4 pt-2 md:pt-6", className)}>
      <div className="min-w-0">
        {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        <h1 className="truncate text-2xl font-bold tracking-tight md:text-3xl">{title}</h1>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  );
}

export function MonthSwitcher({ className }: { className?: string }) {
  const { key, period, isCurrent, shift, resetDay } = useMonth();
  return (
    <div className={cn("flex items-center gap-1 rounded-full bg-card p-1 shadow-soft ring-1 ring-foreground/[0.05]", className)}>
      <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={() => shift(-1)} aria-label="Previous month">
        <ChevronLeft />
      </Button>
      <div className="min-w-24 text-center leading-tight">
        <div className="text-sm font-semibold">{monthLabel(key)}</div>
        {resetDay !== 1 && <div className="text-[10px] text-muted-foreground">{periodRangeLabel(period)}</div>}
      </div>
      <Button
        variant="ghost"
        size="icon-sm"
        className="rounded-full"
        onClick={() => shift(1)}
        disabled={isCurrent}
        aria-label="Next month"
      >
        <ChevronRight />
      </Button>
    </div>
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-8 flex items-center justify-between">
      <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{children}</h2>
      {action}
    </div>
  );
}
