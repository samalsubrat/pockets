import { cn } from "@/lib/utils";

/** Pocket mark: a rounded pocket with a coin peeking out. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="pk-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#pk-g)" />
      <circle cx="30" cy="15" r="7" fill="#fde68a" />
      <path d="M11 18h26v11c0 7.2-5.8 13-13 13S11 36.2 11 29V18Z" fill="#fff" />
      <path d="M17 26c2.2 2.4 4.5 3.6 7 3.6s4.8-1.2 7-3.6" stroke="#059669" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <LogoMark />
      <span className="text-lg font-bold tracking-tight">Pocket</span>
    </span>
  );
}
