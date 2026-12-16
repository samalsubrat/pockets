"use client";

import { motion } from "framer-motion";
import { CloudOff, LoaderCircle, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { AddEntryProvider, useAddEntry } from "@/client/add-entry-context";
import { MonthProvider } from "@/client/month-context";
import { useMeta, useSyncState } from "@/client/queries";
import { flushOutbox } from "@/client/sync";
import { registerServiceWorker, warmAppShell } from "@/client/sw-register";
import { useHydrated } from "@/client/use-hydrated";
import { AddEntrySheet } from "@/components/add-entry/add-entry-sheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useQueryClient } from "@tanstack/react-query";
import { InstallPrompt } from "./install-prompt";
import { Logo } from "./logo";
import { isActive, SIDEBAR, TABS } from "./nav";

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <MonthProvider>
      <AddEntryProvider>
        <ShellInner>{children}</ShellInner>
      </AddEntryProvider>
    </MonthProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { open } = useAddEntry();
  const hydrated = useHydrated();

  return (
    <div className="min-h-dvh md:pl-64">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r bg-sidebar px-4 py-6 md:flex">
        <Link href="/" className="px-2">
          <Logo />
        </Link>
        <Button className="mt-8 h-11 rounded-2xl text-[15px] font-semibold" onClick={() => open()}>
          <Plus /> Add entry
          <kbd className="ml-auto rounded-md bg-primary-foreground/20 px-1.5 text-[11px] font-medium">N</kbd>
        </Button>
        <nav className="mt-6 flex flex-1 flex-col gap-1" aria-label="Main">
          {SIDEBAR.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <item.icon className="size-[18px]" strokeWidth={active ? 2.25 : 1.9} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        {hydrated && <SyncBadge />}
      </aside>

      {/* Mobile offline / sync strip */}
      <div className="sticky top-0 z-20 md:hidden">{hydrated && <SyncStrip />}</div>

      <main className="mx-auto w-full max-w-5xl px-4 pb-[calc(env(safe-area-inset-bottom)+112px)] pt-[max(env(safe-area-inset-top),8px)] md:px-8 md:pb-16">
        {children}
      </main>

      {/* Floating + */}
      <motion.button
        whileTap={{ scale: 0.9 }}
        onClick={() => open()}
        aria-label="Add entry"
        className="fixed bottom-[calc(env(safe-area-inset-bottom)+80px)] right-4 z-30 grid size-14 place-items-center rounded-full bg-primary text-primary-foreground shadow-lift md:bottom-8 md:right-8"
      >
        <Plus className="size-7" strokeWidth={2.5} />
      </motion.button>

      {/* Mobile tab bar */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/85 pb-safe backdrop-blur-xl md:hidden"
        aria-label="Main"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {TABS.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex flex-col items-center gap-1 pb-2 pt-2.5 text-[10px] font-medium transition-colors",
                  active ? "text-primary" : "text-muted-foreground",
                )}
                aria-current={active ? "page" : undefined}
              >
                {active && <motion.span layoutId="tab-dot" className="absolute top-0 h-0.5 w-8 rounded-full bg-primary" />}
                <item.icon className="size-[22px]" strokeWidth={active ? 2.25 : 1.8} />
                {item.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {hydrated && (
        <>
          <ShellEffects />
          <AddEntrySheet />
          <InstallPrompt />
        </>
      )}
    </div>
  );
}

/** Client-only side effects: SW, sync, offline warm-up, shortcuts. */
function ShellEffects() {
  const pathname = usePathname();
  const router = useRouter();
  const { open } = useAddEntry();
  const qc = useQueryClient();
  const meta = useMeta();
  const warmed = useRef(false);

  // Service worker + first sync.
  useEffect(() => {
    void registerServiceWorker();
    void flushOutbox(qc);
    const onVisible = () => document.visibilityState === "visible" && void flushOutbox(qc);
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [qc]);

  // Once we know the user is signed in, cache every screen for offline cold starts.
  useEffect(() => {
    if (meta.isSuccess && !warmed.current) {
      warmed.current = true;
      void warmAppShell();
    }
  }, [meta.isSuccess]);

  // Manifest shortcuts / notification deep links: /?add=expense|income|investment
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const add = params.get("add");
    if (add) {
      const type = add === "income" ? "INCOME" : add === "investment" ? "INVESTMENT" : "EXPENSE";
      open({ prefill: { type } });
      params.delete("add");
      const qs = params.toString();
      router.replace(`${pathname}${qs ? `?${qs}` : ""}`, { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcut: "n" opens a new entry on desktop.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "n" && !e.metaKey && !e.ctrlKey && !e.altKey && !document.querySelector("[data-vaul-drawer]")) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return null;
}

function SyncStrip() {
  const { pending, online } = useSyncState();
  if (online && pending === 0) return null;
  return (
    <div
      role="status"
      className={cn(
        "flex items-center justify-center gap-2 px-4 py-1.5 text-xs font-medium",
        online ? "bg-accent text-accent-foreground" : "bg-amber-soft text-foreground",
      )}
    >
      {online ? <LoaderCircle className="size-3.5 animate-spin" /> : <CloudOff className="size-3.5" />}
      {online
        ? `Syncing ${pending} change${pending === 1 ? "" : "s"}…`
        : pending
          ? `Offline · ${pending} entr${pending === 1 ? "y" : "ies"} saved on this device`
          : "Offline · showing your last synced data"}
    </div>
  );
}

function SyncBadge() {
  const { pending, online } = useSyncState();
  return (
    <div className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-muted-foreground">
      <span className={cn("size-2 rounded-full", !online ? "bg-amber" : pending ? "animate-pulse bg-primary" : "bg-success")} />
      {!online ? `Offline${pending ? ` · ${pending} pending` : ""}` : pending ? `Syncing ${pending}…` : "All changes synced"}
    </div>
  );
}
