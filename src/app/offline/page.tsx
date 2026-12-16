import type { Metadata } from "next";
import Link from "next/link";
import { LogoMark } from "@/components/shell/logo";

export const metadata: Metadata = { title: "Offline" };

/** Served by the service worker when a page isn't cached and the network is down. */
export default function OfflinePage() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <LogoMark className="size-14 opacity-90" />
      <h1 className="text-2xl font-bold tracking-tight">You&apos;re offline</h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        This screen hasn&apos;t been saved for offline use yet. Your dashboard and transactions still work — and anything you add
        syncs when you&apos;re back online.
      </p>
      <Link href="/" className="rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground">
        Go to dashboard
      </Link>
    </div>
  );
}
