"use client";

import { useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  ChevronRight,
  Download,
  FileSpreadsheet,
  LogOut,
  MessageSquareText,
  Monitor,
  Moon,
  PiggyBank,
  Repeat,
  Shapes,
  Sun,
  Tag,
  Target,
  Trash,
  TriangleAlert,
} from "lucide-react";
import { signOut } from "next-auth/react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api } from "@/client/api";
import { clearOutbox, readOutbox } from "@/client/outbox";
import { clearPersistedCache } from "@/client/persist";
import { currentSubscription, pushSupport, subscribePush, unsubscribePush, type PushSupport } from "@/client/push";
import { useMeta, useUpdateSettings } from "@/client/queries";
import { clearSwCaches } from "@/client/sw-register";
import { PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, ErrorState } from "@/components/states";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { CURRENCIES } from "@/lib/defaults";
import { formatMoney, paiseToRupeeString, parseMoney } from "@/lib/money";
import type { Settings } from "@/lib/types";
import { cn } from "@/lib/utils";

export function ProfileView() {
  const meta = useMeta();
  if (meta.isError) return <ErrorState error={meta.error} onRetry={() => meta.refetch()} className="mt-16" />;
  if (!meta.data)
    return (
      <div>
        <PageHeader title="Profile" />
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton lines={5} />
          <CardSkeleton lines={4} />
        </div>
      </div>
    );
  return <ProfileInner settings={meta.data.settings} pushSubscribed={meta.data.pushSubscribed} />;
}

function ProfileInner({ settings, pushSubscribed }: { settings: Settings; pushSubscribed: boolean }) {
  const update = useUpdateSettings();
  const qc = useQueryClient();
  const initials = (settings.name ?? settings.email).slice(0, 2).toUpperCase();
  const [deleteOpen, setDeleteOpen] = useState(false);

  const logout = async () => {
    const pending = (await readOutbox()).length;
    if (pending > 0 && !confirm(`${pending} entr${pending === 1 ? "y hasn't" : "ies haven't"} synced yet and will be lost. Sign out anyway?`)) return;
    await Promise.all([clearOutbox(), clearPersistedCache(), clearSwCaches()]);
    qc.clear();
    await signOut({ redirectTo: "/login" });
  };

  return (
    <div>
      <PageHeader title="Profile" />

      <Card className="flex-row items-center gap-4 px-5">
        <Avatar className="size-14">
          {settings.image && <AvatarImage src={settings.image} alt="" />}
          <AvatarFallback className="bg-accent text-lg font-semibold text-accent-foreground">{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <NameField value={settings.name} onSave={(name) => update.mutate({ name })} />
          <p className="truncate text-sm text-muted-foreground">{settings.email}</p>
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
        <QuickLink href="/budgets" icon={PiggyBank} label="Budgets" />
        <QuickLink href="/categories" icon={Shapes} label="Categories" />
        <QuickLink href="/goals" icon={Target} label="Goals & badges" />
        <QuickLink href="/recurring" icon={Repeat} label="Recurring" />
      </div>

      <SectionTitle>Money</SectionTitle>
      <Card className="gap-0 py-0">
        <Row label="Monthly income" hint="Used for 50/30/20 and safe-to-spend">
          <MoneyField value={settings.monthlyIncome} onSave={(v) => update.mutate({ monthlyIncome: v })} />
        </Row>
        <Row label="Currency">
          <Select value={settings.currency} onValueChange={(currency) => update.mutate({ currency })}>
            <SelectTrigger className="w-44 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
        <Row label="Budget month starts on" hint="e.g. your salary day">
          <Select value={String(settings.budgetResetDay)} onValueChange={(v) => update.mutate({ budgetResetDay: Number(v) })}>
            <SelectTrigger className="w-28 rounded-xl">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              {Array.from({ length: 28 }, (_, i) => i + 1).map((d) => (
                <SelectItem key={d} value={String(d)}>
                  {ordinal(d)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Row>
      </Card>

      <SectionTitle>Appearance</SectionTitle>
      <Card className="gap-0 py-0">
        <Row label="Theme">
          <ThemeToggle />
        </Row>
      </Card>

      <SectionTitle>Notifications</SectionTitle>
      <Card className="gap-0 py-0">
        <PushRow serverSubscribed={pushSubscribed} />
        <Row label="Budget alerts" hint="At 80% and 100% of a category budget">
          <Switch checked={settings.notifyBudgetAlerts} onCheckedChange={(v) => update.mutate({ notifyBudgetAlerts: v })} />
        </Row>
        <Row label="Daily reminder" hint="Only if you haven't logged anything that day">
          <div className="flex items-center gap-2">
            {settings.notifyDailyReminder && (
              <Select value={String(settings.reminderHour)} onValueChange={(v) => update.mutate({ reminderHour: Number(v) })}>
                <SelectTrigger className="w-24 rounded-xl" aria-label="Reminder time">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {Array.from({ length: 24 }, (_, h) => (
                    <SelectItem key={h} value={String(h)}>
                      {hourLabel(h)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Switch checked={settings.notifyDailyReminder} onCheckedChange={(v) => update.mutate({ notifyDailyReminder: v })} />
          </div>
        </Row>
        <TimezoneSync current={settings.timezone} onSync={(timezone) => update.mutate({ timezone })} />
      </Card>

      <SectionTitle>Import & rules</SectionTitle>
      <Card className="gap-0 py-0">
        <LinkRow href="/import" icon={MessageSquareText} label="Paste bank SMS" hint="Pre-fill an entry from a UPI / bank alert" />
        <LinkRow href="/import?tab=csv" icon={FileSpreadsheet} label="Import statement CSV" hint="Map columns, preview, skip duplicates" />
        <LinkRow href="/rules" icon={Tag} label="Merchant rules" hint="“Swiggy” → Food, and more" />
      </Card>

      <SectionTitle>Your data</SectionTitle>
      <Card className="gap-0 py-0">
        <a href="/api/export" className="flex items-center gap-3 border-b px-5 py-4 transition-colors hover:bg-muted/40" download>
          <Download className="size-5 text-muted-foreground" />
          <span className="flex-1">
            <span className="block text-sm font-medium">Export CSV</span>
            <span className="block text-xs text-muted-foreground">Every entry you&apos;ve ever logged</span>
          </span>
          <ChevronRight className="size-4 text-muted-foreground" />
        </a>
        <button onClick={logout} className="flex w-full items-center gap-3 border-b px-5 py-4 text-left transition-colors hover:bg-muted/40">
          <LogOut className="size-5 text-muted-foreground" />
          <span className="flex-1 text-sm font-medium">Sign out</span>
        </button>
        <button
          onClick={() => setDeleteOpen(true)}
          className="flex w-full items-center gap-3 px-5 py-4 text-left text-coral transition-colors hover:bg-coral-soft/50"
        >
          <Trash className="size-5" />
          <span className="flex-1 text-sm font-medium">Delete account & data</span>
        </button>
      </Card>
      <p className="mt-6 text-center text-xs text-muted-foreground">Pocket · made for every rupee 🇮🇳</p>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </div>
  );
}

function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
function hourLabel(h: number) {
  const ampm = h < 12 ? "AM" : "PM";
  const hr = h % 12 === 0 ? 12 : h % 12;
  return `${hr} ${ampm}`;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b px-5 py-3.5 last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function LinkRow({ href, icon: Icon, label, hint }: { href: string; icon: typeof Bell; label: string; hint: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 border-b px-5 py-4 transition-colors last:border-0 hover:bg-muted/40">
      <Icon className="size-5 text-muted-foreground" />
      <span className="flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  );
}

function QuickLink({ href, icon: Icon, label }: { href: string; icon: typeof Bell; label: string }) {
  return (
    <Link
      href={href}
      className="flex items-center gap-3 rounded-2xl bg-card p-4 text-sm font-medium shadow-soft ring-1 ring-foreground/[0.05] transition hover:shadow-lift"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-accent text-accent-foreground">
        <Icon className="size-[18px]" />
      </span>
      {label}
    </Link>
  );
}

function NameField({ value, onSave }: { value: string | null; onSave: (v: string | null) => void }) {
  const [v, setV] = useState(value ?? "");
  return (
    <input
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v.trim() !== (value ?? "") && onSave(v.trim() || null)}
      onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
      placeholder="Add your name"
      maxLength={60}
      className="-ml-1 w-full rounded-lg bg-transparent px-1 text-lg font-semibold outline-none ring-primary/40 focus:ring-2"
      aria-label="Your name"
    />
  );
}

function MoneyField({ value, onSave }: { value: number | null; onSave: (v: number | null) => void }) {
  const [v, setV] = useState(value ? paiseToRupeeString(value) : "");
  const commit = () => {
    const p = v.trim() ? parseMoney(v) : null;
    if (v.trim() && p === null) return toast.error("Enter a valid amount");
    if (p !== value) onSave(p);
  };
  return (
    <div className="relative w-36">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">₹</span>
      <input
        inputMode="decimal"
        value={v}
        onChange={(e) => setV(e.target.value.replace(/[^\d.,]/g, ""))}
        onBlur={commit}
        onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
        placeholder="Not set"
        className="h-9 w-full rounded-xl border bg-background pl-7 pr-3 text-right text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
        aria-label="Monthly income"
      />
      {value ? <span className="sr-only">{formatMoney(value)}</span> : null}
    </div>
  );
}

function ThemeToggle() {
  // Rendered client-side only (inside ClientPage), so `theme` is already resolved.
  const { theme, setTheme } = useTheme();
  const mounted = true;
  const opts = [
    { v: "light", icon: Sun, label: "Light" },
    { v: "system", icon: Monitor, label: "System" },
    { v: "dark", icon: Moon, label: "Dark" },
  ];
  return (
    <div className="flex rounded-full bg-muted p-0.5" role="radiogroup" aria-label="Theme">
      {opts.map((o) => (
        <button
          key={o.v}
          role="radio"
          aria-checked={mounted && theme === o.v}
          onClick={() => setTheme(o.v)}
          className={cn(
            "flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium",
            mounted && theme === o.v ? "bg-card shadow-soft" : "text-muted-foreground",
          )}
        >
          <o.icon className="size-3.5" />
          <span className="hidden sm:inline">{o.label}</span>
        </button>
      ))}
    </div>
  );
}

function PushRow({ serverSubscribed }: { serverSubscribed: boolean }) {
  const qc = useQueryClient();
  const [support] = useState<PushSupport>(() => pushSupport());
  const [on, setOn] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void currentSubscription().then((s) => setOn(!!s));
  }, []);

  const toggle = async (next: boolean) => {
    setBusy(true);
    try {
      if (next) {
        await subscribePush();
        setOn(true);
        toast.success("Notifications on for this device");
      } else {
        await unsubscribePush();
        setOn(false);
      }
      void qc.invalidateQueries({ queryKey: ["meta"] });
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const test = () =>
    api("/api/push", { method: "PUT" })
      .then(() => toast.success("Test notification sent"))
      .catch((e: Error) => toast.error(e.message));

  if (!support.ok) {
    const msg = {
      unsupported: "This browser doesn't support push notifications. You'll still see alerts inside the app.",
      "ios-not-installed": "On iPhone, add Pocket to your Home Screen (Share → Add to Home Screen) to enable notifications. Until then, alerts show inside the app.",
      "not-configured": "Push isn't configured on this server yet. Alerts still show inside the app.",
      denied: "Notifications are blocked for this site. Enable them in your browser settings.",
    }[support.reason];
    return (
      <div className="flex gap-3 border-b px-5 py-3.5">
        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber" />
        <p className="text-xs text-muted-foreground">{msg}</p>
      </div>
    );
  }
  return (
    <Row label="Push on this device" hint={serverSubscribed && !on ? "Enabled on another device" : "Budget alerts & reminders"}>
      <div className="flex items-center gap-2">
        {on && (
          <Button variant="ghost" size="sm" className="rounded-full" onClick={test}>
            Test
          </Button>
        )}
        <Switch checked={on} disabled={busy} onCheckedChange={toggle} aria-label="Push notifications" />
      </div>
    </Row>
  );
}

function TimezoneSync({ current, onSync }: { current: string; onSync: (tz: string) => void }) {
  const [tz] = useState(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
  if (!tz || tz === current) return null;
  return (
    <div className="flex items-center justify-between gap-3 px-5 py-3 text-xs text-muted-foreground">
      <span>
        Reminders use {current}. This device is on {tz}.
      </span>
      <Button size="sm" variant="outline" className="rounded-full" onClick={() => onSync(tz)}>
        Use {tz.split("/").pop()?.replace("_", " ")}
      </Button>
    </div>
  );
}

function DeleteAccountDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      await api("/api/account", { method: "DELETE", json: { confirm: text } });
      await Promise.all([clearOutbox(), clearPersistedCache(), clearSwCaches()]);
      qc.clear();
      await signOut({ redirectTo: "/login?deleted=1" });
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete your account?</AlertDialogTitle>
          <AlertDialogDescription>
            This permanently deletes every entry, budget, category and setting. It can&apos;t be undone. Export a CSV first if you
            want a copy.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder='Type "DELETE" to confirm'
          className="h-11 w-full rounded-xl border bg-background px-3 text-sm outline-none ring-coral/40 focus:ring-2"
          aria-label="Confirmation"
        />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button className="bg-coral text-white hover:bg-coral/90" disabled={text.trim().toLowerCase() !== "delete" || busy} onClick={go}>
            Delete everything
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
