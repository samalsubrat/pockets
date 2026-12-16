"use client";

/** Routes warmed into the SW cache after sign-in so cold offline launches work everywhere. */
export const APP_ROUTES = [
  "/",
  "/transactions",
  "/insights",
  "/investments",
  "/profile",
  "/budgets",
  "/categories",
  "/goals",
  "/rules",
  "/import",
  "/recurring",
];

export async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return null;
  if (process.env.NODE_ENV !== "production" && !process.env.NEXT_PUBLIC_SW_IN_DEV) return null;
  try {
    const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
    return reg;
  } catch (e) {
    console.warn("SW registration failed", e);
    return null;
  }
}

export async function warmAppShell() {
  const reg = await navigator.serviceWorker?.ready;
  reg?.active?.postMessage({ type: "WARM", urls: APP_ROUTES });
}

export async function clearSwCaches() {
  const reg = await navigator.serviceWorker?.getRegistration();
  reg?.active?.postMessage({ type: "CLEAR" });
  if ("caches" in window) {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith("pocket-")).map((k) => caches.delete(k)));
  }
}
