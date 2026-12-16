"use client";

import { Delete } from "lucide-react";
import { useRef } from "react";
import { groupIndian } from "@/lib/money";
import { cn } from "@/lib/utils";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"] as const;
export type KeypadKey = (typeof KEYS)[number] | "clear";

/** Applies a key to an amount string ("1234.5"). Max 8 integer digits, 2 decimals. */
export function applyKey(current: string, key: KeypadKey): string {
  if (key === "clear") return "";
  if (key === "back") return current.slice(0, -1);
  if (key === ".") {
    if (current.includes(".")) return current;
    return (current || "0") + ".";
  }
  const [int, dec] = current.split(".");
  if (dec !== undefined) return dec.length >= 2 ? current : current + key;
  if (int === "0") return key;
  if (int.length >= 8) return current;
  return current + key;
}

export function amountStrToPaise(s: string) {
  if (!s || s === ".") return 0;
  const [int, dec = ""] = s.split(".");
  return Number(int || "0") * 100 + Number((dec + "00").slice(0, 2));
}

export function paiseToAmountStr(p: number | null | undefined) {
  if (!p) return "";
  const r = Math.floor(p / 100);
  const d = p % 100;
  return d ? `${r}.${String(d).padStart(2, "0").replace(/0$/, "")}` : String(r);
}

export function AmountDisplay({
  value,
  symbol,
  active,
  onClick,
  shake,
}: {
  value: string;
  symbol: string;
  active: boolean;
  onClick?: () => void;
  shake?: boolean;
}) {
  const [int, dec] = value.split(".");
  const grouped = groupIndian(int || "0");
  const len = grouped.length + (dec !== undefined ? dec.length + 1 : 0);
  const size = len > 11 ? "text-4xl" : len > 8 ? "text-5xl" : "text-6xl";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Amount ${symbol}${grouped}${dec !== undefined ? "." + dec : ""}`}
      className={cn(
        "flex w-full items-baseline justify-center gap-1 py-2 font-semibold tracking-tight tabular-nums transition-colors",
        value ? "text-foreground" : "text-muted-foreground/50",
        shake && "animate-[shake_0.35s_ease-in-out]",
      )}
    >
      <span className="text-3xl font-medium text-muted-foreground">{symbol}</span>
      <span className={cn(size, "leading-none transition-[font-size] duration-150")}>
        {grouped}
        {dec !== undefined && <span>.{dec}</span>}
      </span>
      <span
        aria-hidden
        className={cn(
          "ml-0.5 inline-block h-10 w-[3px] self-center rounded-full bg-primary",
          active ? "animate-pulse" : "opacity-0",
        )}
      />
    </button>
  );
}

export function Keypad({ onKey, className }: { onKey: (k: KeypadKey) => void; className?: string }) {
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vibrate = () => {
    try {
      navigator.vibrate?.(8);
    } catch {
      /* noop */
    }
  };
  return (
    <div className={cn("grid grid-cols-3 gap-1.5", className)} role="group" aria-label="Amount keypad">
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          onPointerDown={() => {
            if (k === "back") holdTimer.current = setTimeout(() => onKey("clear"), 500);
          }}
          onPointerUp={() => holdTimer.current && clearTimeout(holdTimer.current)}
          onPointerLeave={() => holdTimer.current && clearTimeout(holdTimer.current)}
          onClick={() => {
            vibrate();
            onKey(k);
          }}
          aria-label={k === "back" ? "Backspace (hold to clear)" : k === "." ? "Decimal point" : k}
          className="flex h-12 select-none items-center justify-center rounded-2xl bg-muted/60 text-2xl font-medium tabular-nums transition active:scale-95 active:bg-muted sm:h-13"
        >
          {k === "back" ? <Delete className="size-6" strokeWidth={1.75} /> : k}
        </button>
      ))}
    </div>
  );
}
