"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, LoaderCircle, Mail, ShieldCheck, WifiOff, Zap } from "lucide-react";
import { getProviders, signIn } from "next-auth/react";
import { useEffect, useRef, useState } from "react";
import { useHydrated } from "@/client/use-hydrated";
import { LogoMark } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ERRORS: Record<string, string> = {
  Verification: "That code didn't work or has expired. Request a new one.",
  RateLimited: "Too many attempts. Please wait 15 minutes and try again.",
  OAuthAccountNotLinked: "That email is already linked to another sign-in method.",
  AccessDenied: "Access denied.",
  SessionExpired: "Your session ended. Please sign in again.",
  Configuration: "Sign-in is misconfigured on the server.",
  Default: "Something went wrong. Please try again.",
};

const EMAIL_KEY = "pocket:login-email";

/** Everything the URL tells us when the page opens (after a failed code, a session expiry, etc.). */
function readInitial() {
  const sp = new URLSearchParams(window.location.search);
  const cb = sp.get("callbackUrl");
  const err = sp.get("error");
  const saved = sessionStorage.getItem(EMAIL_KEY);
  const resume = Boolean(saved && err === "Verification");
  return {
    callbackUrl: cb && cb.startsWith("/") && !cb.startsWith("//") ? cb : "/",
    error: err ? (ERRORS[err] ?? ERRORS.Default) : null,
    info: sp.get("deleted") ? "Your account and all data were deleted." : null,
    email: resume ? saved! : "",
    step: (resume ? "code" : "email") as "email" | "code",
  };
}

export function LoginView() {
  // The form reads window/sessionStorage on first render, so it mounts after hydration.
  return useHydrated() ? <LoginForm /> : <LoginShell />;
}

function LoginShell() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background px-5">
      <LogoMark className="size-16" />
      <h1 className="mt-5 text-3xl font-bold tracking-tight">Pocket</h1>
    </div>
  );
}

function LoginForm() {
  const [initial] = useState(readInitial);
  const [step, setStep] = useState(initial.step);
  const [email, setEmail] = useState(initial.email);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(initial.error);
  const info = initial.info;
  const callbackUrl = initial.callbackUrl;
  const [google, setGoogle] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    getProviders()
      .then((p) => setGoogle(!!p?.google))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  useEffect(() => {
    if (step === "code") setTimeout(() => codeRef.current?.focus(), 250);
  }, [step]);

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) return setError("Enter a valid email address");
    setBusy(true);
    setError(null);
    try {
      const res = await signIn("email", { email: clean, redirect: false, redirectTo: callbackUrl });
      if (res?.error) {
        setError(ERRORS[res.error] ?? ERRORS.Default);
        return;
      }
      sessionStorage.setItem(EMAIL_KEY, clean);
      setEmail(clean);
      setCode("");
      setStep("code");
      setCooldown(30);
    } catch {
      setError(navigator.onLine ? ERRORS.Default : "You're offline. Connect to the internet to sign in.");
    } finally {
      setBusy(false);
    }
  };

  const verify = (value = code) => {
    if (!/^\d{6}$/.test(value)) return;
    setBusy(true);
    // Full navigation: Auth.js verifies the code, sets the session cookie and redirects.
    const url = new URL("/api/auth/callback/email", window.location.origin);
    url.search = new URLSearchParams({ token: value, email, callbackUrl }).toString();
    window.location.assign(url.href);
  };

  return (
    <div className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-background px-5 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-primary/15 blur-3xl" />
      <div className="relative w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <LogoMark className="size-16" />
          <h1 className="mt-5 text-3xl font-bold tracking-tight">Pocket</h1>
          <p className="mt-2 text-muted-foreground">Track every rupee in under 5 seconds.</p>
        </div>

        <div className="mt-8 rounded-3xl bg-card p-6 shadow-lift ring-1 ring-foreground/[0.05]">
          {info && <p className="mb-4 rounded-xl bg-accent p-3 text-sm text-accent-foreground">{info}</p>}
          {error && (
            <p role="alert" className="mb-4 rounded-xl bg-coral-soft p-3 text-sm text-coral">
              {error}
            </p>
          )}
          <AnimatePresence mode="wait" initial={false}>
            {step === "email" ? (
              <motion.form
                key="email"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                onSubmit={sendCode}
                className="space-y-3"
              >
                <label className="block text-sm font-medium" htmlFor="email">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-12 w-full rounded-2xl border bg-background pl-10 pr-3 text-[15px] outline-none ring-primary/40 focus:ring-2"
                  />
                </div>
                <Button type="submit" className="h-12 w-full rounded-2xl text-[15px] font-semibold" disabled={busy}>
                  {busy ? <LoaderCircle className="animate-spin" /> : "Email me a code"}
                </Button>
                {google && (
                  <>
                    <div className="flex items-center gap-3 py-1 text-xs text-muted-foreground">
                      <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      className="h-12 w-full rounded-2xl text-[15px]"
                      onClick={() => signIn("google", { redirectTo: callbackUrl })}
                    >
                      <GoogleIcon /> Continue with Google
                    </Button>
                  </>
                )}
              </motion.form>
            ) : (
              <motion.form
                key="code"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  verify();
                }}
                className="space-y-4"
              >
                <button
                  type="button"
                  onClick={() => {
                    setStep("email");
                    setError(null);
                  }}
                  className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-4" /> Change email
                </button>
                <div>
                  <p className="font-semibold">Enter the 6-digit code</p>
                  <p className="text-sm text-muted-foreground">
                    Sent to <b className="text-foreground">{email}</b>. It expires in 10 minutes.
                  </p>
                </div>
                <OtpInput
                  inputRef={codeRef}
                  value={code}
                  onChange={(v) => {
                    setCode(v);
                    if (v.length === 6) verify(v);
                  }}
                />
                <Button type="submit" className="h-12 w-full rounded-2xl text-[15px] font-semibold" disabled={busy || code.length !== 6}>
                  {busy ? <LoaderCircle className="animate-spin" /> : "Verify & sign in"}
                </Button>
                <button
                  type="button"
                  disabled={cooldown > 0 || busy}
                  onClick={() => sendCode()}
                  className="w-full text-center text-sm font-medium text-primary disabled:text-muted-foreground"
                >
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                </button>
                {process.env.NODE_ENV !== "production" && (
                  <p className="text-center text-xs text-muted-foreground">Dev mode without SMTP_USER/SMTP_PASS: the code is printed in the server console.</p>
                )}
              </motion.form>
            )}
          </AnimatePresence>
        </div>

        <ul className="mt-8 grid grid-cols-3 gap-3 text-center text-xs text-muted-foreground">
          <li className="flex flex-col items-center gap-1.5">
            <Zap className="size-4 text-primary" /> 5-second entry
          </li>
          <li className="flex flex-col items-center gap-1.5">
            <WifiOff className="size-4 text-primary" /> Works offline
          </li>
          <li className="flex flex-col items-center gap-1.5">
            <ShieldCheck className="size-4 text-primary" /> Private by design
          </li>
        </ul>
      </div>
    </div>
  );
}

function OtpInput({
  value,
  onChange,
  inputRef,
}: {
  value: string;
  onChange: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}) {
  return (
    <div className="relative" onClick={() => inputRef.current?.focus()}>
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="\d{6}"
        maxLength={6}
        aria-label="6-digit code"
        className="absolute inset-0 z-10 h-full w-full cursor-text opacity-0"
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className={cn(
              "grid h-14 place-items-center rounded-2xl border bg-background text-2xl font-semibold tabular-nums transition",
              i === value.length && "border-primary ring-2 ring-primary/30",
            )}
          >
            {value[i] ?? ""}
          </div>
        ))}
      </div>
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5" aria-hidden>
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.27-4.74 3.27-8.1z" />
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A11 11 0 0 0 12 23z" />
      <path fill="#FBBC05" d="M5.84 14.09A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.09V7.07H2.18A11 11 0 0 0 1 12c0 1.78.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1A11 11 0 0 0 2.18 7.07l3.66 2.84C6.71 7.31 9.14 5.38 12 5.38z" />
    </svg>
  );
}
