"use client";

import { AnimatePresence, motion } from "framer-motion";
import { Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { LogoMark } from "./logo";

interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "pocket:install-dismissed";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIosSafari() {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const safari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  return ios && safari;
}

function snoozed() {
  const v = Number(localStorage.getItem(DISMISS_KEY) ?? 0);
  return Date.now() - v < SNOOZE_MS;
}

/**
 * Android/desktop: a custom banner driven by `beforeinstallprompt`.
 * iOS Safari: a sheet explaining Share → Add to Home Screen.
 */
export function InstallPrompt() {
  const [evt, setEvt] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState<"banner" | "ios" | null>(null);
  const [iosOpen, setIosOpen] = useState(false);

  useEffect(() => {
    if (isStandalone() || snoozed()) return;
    const onBip = (e: Event) => {
      e.preventDefault();
      setEvt(e as BeforeInstallPromptEvent);
      setTimeout(() => setShow("banner"), 2500);
    };
    window.addEventListener("beforeinstallprompt", onBip);
    const onInstalled = () => setShow(null);
    window.addEventListener("appinstalled", onInstalled);
    let t: ReturnType<typeof setTimeout> | undefined;
    if (isIosSafari()) t = setTimeout(() => setShow("ios"), 4000);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBip);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) clearTimeout(t);
    };
  }, []);

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(null);
    setIosOpen(false);
  };

  const install = async () => {
    if (show === "ios") return setIosOpen(true);
    if (!evt) return;
    await evt.prompt();
    const choice = await evt.userChoice;
    if (choice.outcome === "accepted") setShow(null);
    else dismiss();
    setEvt(null);
  };

  return (
    <>
      <AnimatePresence>
        {show && (
          <motion.div
            initial={{ y: 24, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 24, opacity: 0 }}
            className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+84px)] z-40 mx-auto max-w-md md:bottom-6 md:left-auto md:right-6 md:mx-0"
            role="dialog"
            aria-label="Install Pocket"
          >
            <div className="flex items-center gap-3 rounded-2xl bg-card p-3 pr-2 shadow-lift ring-1 ring-foreground/[0.06]">
              <LogoMark className="size-11" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">Install Pocket</p>
                <p className="text-xs text-muted-foreground">One-tap access, works offline, quick-add shortcuts.</p>
              </div>
              <Button size="sm" className="rounded-full" onClick={install}>
                <Download /> Install
              </Button>
              <Button variant="ghost" size="icon-sm" className="rounded-full" onClick={dismiss} aria-label="Not now">
                <X />
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <Drawer open={iosOpen} onOpenChange={setIosOpen}>
        <DrawerContent>
          <div className="mx-auto w-full max-w-md px-6 pb-[max(env(safe-area-inset-bottom),24px)] pt-4">
            <div className="flex items-center gap-3">
              <LogoMark className="size-12" />
              <div>
                <DrawerTitle className="text-lg font-semibold">Add Pocket to your Home Screen</DrawerTitle>
                <DrawerDescription>Opens full-screen, works offline, and can send reminders.</DrawerDescription>
              </div>
            </div>
            <ol className="mt-6 space-y-4 text-sm">
              <li className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">1</span>
                <span>
                  Tap the <Share className="mx-1 inline size-4 text-[#007aff]" /> <b>Share</b> button in Safari&apos;s toolbar.
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">2</span>
                <span>
                  Scroll and choose <SquarePlus className="mx-1 inline size-4" /> <b>Add to Home Screen</b>.
                </span>
              </li>
              <li className="flex items-center gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent font-semibold text-accent-foreground">3</span>
                <span>
                  Tap <b>Add</b>. Open Pocket from your Home Screen to enable notifications.
                </span>
              </li>
            </ol>
            <Button variant="secondary" className="mt-6 h-11 w-full rounded-2xl" onClick={dismiss}>
              Got it
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
