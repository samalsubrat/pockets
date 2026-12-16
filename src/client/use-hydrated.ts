"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * false while prerendering / during hydration, true afterwards.
 * Everything that depends on "today" or on per-user data renders only once this is true,
 * so the prerendered app shell stays static (and cacheable for offline use).
 */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}
