"use client";

import { CloudOff, RefreshCw, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
  className,
  art,
}: {
  icon?: LucideIcon;
  title: string;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
  art?: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col items-center px-6 py-10 text-center", className)}>
      {art ??
        (Icon && (
          <div className="relative mb-4">
            <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-primary/10 blur-xl" />
            <div className="grid size-14 place-items-center rounded-2xl bg-accent text-accent-foreground">
              <Icon className="size-7" strokeWidth={1.75} />
            </div>
          </div>
        ))}
      <h3 className="text-base font-semibold">{title}</h3>
      {body && <p className="mt-1 max-w-xs text-sm text-muted-foreground">{body}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  className,
}: {
  error: Error | null;
  onRetry?: () => void;
  className?: string;
}) {
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <EmptyState
      className={className}
      icon={CloudOff}
      title={offline ? "You're offline" : "Couldn't load this"}
      body={
        offline
          ? "We'll show your data as soon as you're back online. New entries still save on this device."
          : (error?.message ?? "Something went wrong on our side. Give it another go.")
      }
      action={
        onRetry && (
          <Button variant="outline" onClick={onRetry} className="rounded-full">
            <RefreshCw /> Try again
          </Button>
        )
      }
    />
  );
}

export function CardSkeleton({ className, lines = 2 }: { className?: string; lines?: number }) {
  return (
    <div className={cn("rounded-2xl bg-card p-5 shadow-soft ring-1 ring-foreground/[0.05]", className)}>
      <Skeleton className="h-3 w-20" />
      <Skeleton className="mt-3 h-7 w-32" />
      {Array.from({ length: lines - 1 }).map((_, i) => (
        <Skeleton key={i} className="mt-3 h-3 w-full" />
      ))}
    </div>
  );
}

export function ListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-1">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-1 py-3">
          <Skeleton className="size-10 rounded-xl" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-1/4" />
          </div>
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}
