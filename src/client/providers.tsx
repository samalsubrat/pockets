"use client";

import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { ThemeProvider } from "next-themes";
import { useState, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ApiError } from "./api";
import { persister } from "./persist";

const DAY = 24 * 60 * 60 * 1000;
export const CACHE_BUSTER = "pocket-v1";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Keep everything for the persister (30 * DAY would overflow setTimeout's 32-bit limit).
            gcTime: Number.POSITIVE_INFINITY,
            retry: (count, err) => !(err instanceof ApiError && err.status >= 400 && err.status < 500) && count < 2,
            refetchOnWindowFocus: true,
          },
        },
      }),
  );
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <PersistQueryClientProvider
        client={client}
        persistOptions={{
          persister,
          maxAge: 30 * DAY,
          buster: CACHE_BUSTER,
          dehydrateOptions: { shouldDehydrateQuery: (q) => q.state.status === "success" },
        }}
      >
        <TooltipProvider delayDuration={300}>
          {children}
          <Toaster position="top-center" richColors closeButton={false} offset={16} mobileOffset={{ top: 12 }} />
        </TooltipProvider>
      </PersistQueryClientProvider>
    </ThemeProvider>
  );
}
