"use client";

import type { ReactNode } from "react";
import { useHydrated } from "@/client/use-hydrated";

/** Static skeleton that goes into each page's prerendered shell. */
export function PageFallback() {
  return (
    <div className="pt-4 md:pt-8" aria-busy="true">
      <div className="h-7 w-40 animate-pulse rounded-lg bg-muted" />
      <div className="mt-6 h-48 animate-pulse rounded-3xl bg-muted" />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
        <div className="h-24 animate-pulse rounded-2xl bg-muted" />
      </div>
    </div>
  );
}

/**
 * Pages are client-rendered from cached/offline data and depend on "today", so they render
 * a static skeleton during prerender and mount the real view after hydration.
 */
export function ClientPage({ children }: { children: ReactNode }) {
  return useHydrated() ? children : <PageFallback />;
}
