"use client";

import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  Flame,
  MessageSquareText,
  PiggyBank,
  Plus,
  Sparkles,
  Target,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useAddEntry } from "@/client/add-entry-context";
import { useCategoryMap, useDeleteWithUndo } from "@/client/hooks";
import { useMonth } from "@/client/month-context";
import { useMeta, useTxns, useUpdateSettings } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { CountUp, Delta } from "@/components/money";
import { MonthSwitcher, PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, EmptyState, ErrorState, ListSkeleton } from "@/components/states";
import { TxnRow } from "@/components/txn-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { getPeriod, monthLabel, shiftMonthKey } from "@/lib/dates";
import { formatMoney, parseMoney } from "@/lib/money";
import {
  budgetAlerts,
  budgetHealth,
  categoryRows,
  change,
  recommendedSpend,
  safeToSpendPerDay,
  savingsRate,
  totalsFor,
  underBudgetStreak,
  type HealthStatus,
} from "@/lib/stats";
import { cn } from "@/lib/utils";
import { BudgetBar } from "./budget-bar";

const HEALTH: Record<HealthStatus, { label: string; cls: string }> = {
  under: { label: "Under Budget", cls: "bg-success-soft text-success" },
  "on-track": { label: "On Track", cls: "bg-amber-soft text-amber" },
  over: { label: "Over Budget", cls: "bg-coral-soft text-coral" },
};

function greeting() {
  const h = new Date().getHours();
  return h < 5 ? "Up late" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function Dashboard() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const cats = useCategoryMap();
  const { open } = useAddEntry();
  const del = useDeleteWithUndo();

  const data = useMemo(() => {
    if (!meta.data || !tq.data) return null;
    const { settings, budgets, categories } = meta.data;
    const txns = tq.data;
    const cur = totalsFor(txns, m.period);
    const prev = totalsFor(txns, getPeriod(shiftMonthKey(m.key, -1), m.resetDay));
    const rec = recommendedSpend(budgets, m.key, settings.monthlyIncome, cur.income);
    const health = budgetHealth(cur.expense, rec.amount, m.period, m.today);
    const streak = underBudgetStreak({
      txns,
      budgets,
      monthlyIncome: settings.monthlyIncome,
      currentKey: m.currentKey,
      resetDay: m.resetDay,
      maxMonths: 12,
    });
    const todaySpend = txns.filter((t) => t.type === "EXPENSE" && t.date === m.today).reduce((s, t) => s + t.amount, 0);
    const loggedToday = txns.some((t) => t.date === m.today || t.createdAt.slice(0, 10) === m.today);
    const safe = safeToSpendPerDay({
      recommended: rec.amount,
      expense: cur.expense,
      income: cur.income || settings.monthlyIncome || 0,
      investment: cur.investment,
      remainingDays: health.remainingDays,
    });
    const rows = categoryRows(txns, categories, budgets, m.key, m.resetDay);
    const alerts = budgetAlerts(rows);
    const recent = txns.filter((t) => t.date >= m.period.start && t.date < m.period.end).slice(0, 6);
    return { settings, cur, prev, rec, health, streak, todaySpend, safe, rows, alerts, recent, loggedToday, total: txns.length };
  }, [meta.data, tq.data, m.period, m.key, m.resetDay, m.today, m.currentKey]);

  if (meta.isError || tq.isError)
    return <ErrorState error={meta.error ?? tq.error} onRetry={() => (meta.refetch(), tq.refetch())} className="mt-16" />;

  if (!data) return <DashboardSkeleton />;

  const { settings, cur, prev, rec, health, streak, todaySpend, safe, rows, alerts, recent } = data;
  const firstName = settings.name?.split(" ")[0];
  const rate = savingsRate(cur.income, cur.expense);
  const leftTone = cur.left < 0 ? "text-coral-soft" : "";

  return (
    <div>
      <PageHeader
        subtitle={`${greeting()}${firstName ? `, ${firstName}` : ""} 👋`}
        title="Overview"
        actions={<MonthSwitcher />}
      />

      {!settings.monthlyIncome && !settings.onboarded && <IncomeOnboarding />}

      {data.total === 0 ? (
        <Card className="mt-2">
          <EmptyState
            icon={Wallet}
            title="Your pocket is empty"
            body="Log your first expense — it takes under 5 seconds. Tap + anytime, even offline."
            action={
              <div className="flex flex-col items-center gap-3">
                <Button className="h-11 rounded-full px-6" onClick={() => open()}>
                  <Plus /> Add first expense
                </Button>
                <Link href="/import" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
                  <MessageSquareText className="size-3.5" /> or paste a bank SMS
                </Link>
              </div>
            }
          />
        </Card>
      ) : (
        <>
          {/* Hero: amount left */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-emerald-500 to-emerald-700 p-6 text-white shadow-lift dark:from-emerald-600 dark:to-emerald-900">
              <div className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10" />
              <div className="pointer-events-none absolute -bottom-16 right-16 size-40 rounded-full bg-white/5" />
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-white/80">Amount left · {monthLabel(m.key)}</p>
                <Delta value={change(cur.left, prev.left)} className="bg-white/15 text-white" />
              </div>
              <CountUp value={cur.left} className={cn("mt-1 block text-5xl font-bold tracking-tight md:text-6xl", leftTone)} />
              <p className="mt-1 text-xs text-white/75">Income − expenses − investments</p>
              {m.isCurrent && (
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-white/15 pt-4">
                  <div>
                    <p className="text-xs text-white/70">Spent today</p>
                    <p className="text-lg font-semibold tabular-nums">{formatMoney(todaySpend)}</p>
                  </div>
                  <div>
                    <p className="text-xs text-white/70">Safe to spend</p>
                    <p className="text-lg font-semibold tabular-nums">
                      {safe === null ? "—" : `${formatMoney(safe)}/day`}
                    </p>
                  </div>
                  {safe !== null && (
                    <p className="col-span-2 -mt-1 text-xs text-white/80">
                      {safe > 0
                        ? `You can spend ${formatMoney(safe)}/day for the rest of the month (${health.remainingDays} day${health.remainingDays === 1 ? "" : "s"} left).`
                        : "You've used this month's budget — try to keep spending to essentials."}
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>

          {/* Stat cards */}
          <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
            <StatCard label="Income" value={cur.income} delta={change(cur.income, prev.income)} dot="bg-series-income" />
            <StatCard label="Expenses" value={cur.expense} delta={change(cur.expense, prev.expense)} invert dot="bg-series-expense" />
            <StatCard
              label="Invested"
              value={cur.investment}
              delta={change(cur.investment, prev.investment)}
              dot="bg-series-invest"
              className="col-span-2 md:col-span-1"
            />
          </div>

          {/* Nudge */}
          {m.isCurrent && !data.loggedToday && new Date().getHours() >= 18 && (
            <button
              onClick={() => open()}
              className="mt-3 flex w-full items-center gap-3 rounded-2xl bg-accent p-4 text-left text-accent-foreground"
            >
              <BellRing className="size-5 shrink-0" />
              <span className="flex-1 text-sm">
                <b>Nothing logged today.</b> Got a chai or a cab to add?
              </span>
              <ArrowRight className="size-4" />
            </button>
          )}

          {/* Alerts */}
          {alerts.length > 0 && (
            <div className="mt-3 space-y-2">
              {alerts.slice(0, 3).map((a) => (
                <Link
                  key={a.category.id}
                  href="/budgets"
                  className={cn(
                    "flex items-center gap-3 rounded-2xl p-3.5 text-sm",
                    a.level === 100 ? "bg-coral-soft" : "bg-amber-soft",
                  )}
                >
                  <TriangleAlert className={cn("size-5 shrink-0", a.level === 100 ? "text-coral" : "text-amber")} />
                  <span className="flex-1">
                    {a.level === 100 && a.spent > (a.budget ?? 0) ? (
                      <>
                        <b>{a.category.name}</b> is over budget by {formatMoney(a.spent - (a.budget ?? 0))}
                      </>
                    ) : a.level === 100 ? (
                      <>
                        <b>{a.category.name}</b> has used its full budget
                      </>
                    ) : (
                      <>
                        <b>{a.category.name}</b> has used {Math.round(a.ratio * 100)}% of its budget
                      </>
                    )}
                  </span>
                  <ArrowRight className="size-4 text-muted-foreground" />
                </Link>
              ))}
            </div>
          )}

          {/* Budget health */}
          <SectionTitle>Budget health</SectionTitle>
          <Card className="gap-4">
            <div className="flex items-start justify-between gap-3 px-5">
              <div>
                <p className="text-sm text-muted-foreground">Actual vs recommended spend</p>
                <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums">
                  {formatMoney(health.actual)}
                  <span className="text-base font-medium text-muted-foreground">
                    {" "}
                    / {rec.amount ? formatMoney(rec.amount) : "—"}
                  </span>
                </p>
              </div>
              {rec.amount > 0 && (
                <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold", HEALTH[health.status].cls)}>
                  {HEALTH[health.status].label}
                </span>
              )}
            </div>
            <div className="px-5">
              {rec.amount > 0 ? (
                <>
                  <BudgetBar spent={health.actual} budget={rec.amount} pace={m.isCurrent ? health.elapsedFraction : undefined} />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {rec.source === "income"
                      ? "Recommended = 80% of income (50% needs + 30% wants). Set category budgets for precision."
                      : m.isCurrent
                        ? `By today you'd ideally have spent about ${formatMoney(health.expectedSoFar)}.`
                        : "Sum of your category budgets for the month."}
                  </p>
                </>
              ) : (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-muted/60 p-3 text-sm">
                  <span className="text-muted-foreground">Add your income or budgets to see how you&apos;re tracking.</span>
                  <Button asChild size="sm" variant="outline" className="rounded-full">
                    <Link href="/budgets">Set up</Link>
                  </Button>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 border-t">
              <div className="flex items-center gap-3 px-5 py-4">
                <span className="grid size-9 place-items-center rounded-xl bg-amber-soft text-amber">
                  <Flame className="size-5" />
                </span>
                <div>
                  <p className="text-lg font-bold leading-none tabular-nums">{streak}</p>
                  <p className="mt-1 text-xs text-muted-foreground">month{streak === 1 ? "" : "s"} under budget</p>
                </div>
              </div>
              <div className="flex items-center gap-3 border-l px-5 py-4">
                <span className="grid size-9 place-items-center rounded-xl bg-success-soft text-success">
                  <PiggyBank className="size-5" />
                </span>
                <div>
                  <p className="text-lg font-bold leading-none tabular-nums">{rate === null ? "—" : `${Math.round(rate * 100)}%`}</p>
                  <p className="mt-1 text-xs text-muted-foreground">savings rate</p>
                </div>
              </div>
            </div>
          </Card>

          {/* Savings goal */}
          {settings.savingsGoal ? (
            <Link href="/goals" className="mt-3 block">
              <Card className="gap-3 transition hover:shadow-lift">
                <div className="flex items-center justify-between px-5">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Target className="size-4 text-primary" /> Savings goal
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatMoney(Math.max(0, cur.income - cur.expense))} / {formatMoney(settings.savingsGoal)}
                  </span>
                </div>
                <div className="px-5">
                  <BudgetBar spent={Math.max(0, cur.income - cur.expense)} budget={settings.savingsGoal} mode="goal" />
                </div>
              </Card>
            </Link>
          ) : null}

          {/* Top categories */}
          {rows.some((r) => r.spent > 0) && (
            <>
              <SectionTitle
                action={
                  <Link href="/budgets" className="text-xs font-medium text-primary">
                    Budgets
                  </Link>
                }
              >
                Where it went
              </SectionTitle>
              <Card className="gap-0 py-2">
                {rows
                  .filter((r) => r.spent > 0)
                  .slice(0, 5)
                  .map((r) => (
                    <Link
                      key={r.category.id}
                      href={`/categories?c=${r.category.id}`}
                      className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-muted/40"
                    >
                      <CategoryAvatar category={r.category} size="sm" />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="truncate text-sm font-medium">{r.category.name}</span>
                          <span className="text-sm font-semibold tabular-nums">{formatMoney(r.spent)}</span>
                        </div>
                        {r.budget ? (
                          <BudgetBar spent={r.spent} budget={r.budget} size="sm" className="mt-1.5" />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            {cur.expense ? `${Math.round((r.spent / cur.expense) * 100)}% of spending` : ""}
                          </p>
                        )}
                      </div>
                    </Link>
                  ))}
              </Card>
            </>
          )}

          {/* Recent */}
          <SectionTitle
            action={
              <Link href="/transactions" className="text-xs font-medium text-primary">
                See all
              </Link>
            }
          >
            Recent
          </SectionTitle>
          {recent.length === 0 ? (
            <Card>
              <EmptyState icon={Sparkles} title="No entries this month" body="Entries you add for this month show up here." />
            </Card>
          ) : (
            <div className="space-y-0.5">
              {recent.map((t) => (
                <TxnRow
                  key={t.id}
                  txn={t}
                  category={cats.get(t.categoryId)}
                  onEdit={(edit) => open({ edit })}
                  onDelete={(x) => del([x])}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StatCard({
  label,
  value,
  delta,
  invert,
  dot,
  className,
}: {
  label: string;
  value: number;
  delta: number | null;
  invert?: boolean;
  dot: string;
  className?: string;
}) {
  return (
    <Card className={cn("gap-1.5 py-4", className)}>
      <div className="flex items-center justify-between px-4">
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <span className={cn("size-2 rounded-full", dot)} />
          {label}
        </span>
        <Delta value={delta} invert={invert} />
      </div>
      <CountUp value={value} className="block px-4 text-2xl font-bold tracking-tight" />
      <p className="px-4 text-[11px] text-muted-foreground">vs last month</p>
    </Card>
  );
}

function IncomeOnboarding() {
  const update = useUpdateSettings();
  const [val, setVal] = useState("");
  const paise = parseMoney(val);
  return (
    <Card className="mb-4 gap-3 bg-accent/60">
      <div className="px-5">
        <p className="font-semibold">What&apos;s your monthly income?</p>
        <p className="text-sm text-muted-foreground">Unlocks budget health, safe-to-spend and 50/30/20 suggestions.</p>
      </div>
      <form
        className="flex gap-2 px-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (paise && paise > 0) update.mutate({ monthlyIncome: paise, onboarded: true });
        }}
      >
        <div className="relative flex-1">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
          <input
            inputMode="decimal"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            placeholder="75,000"
            className="h-10 w-full rounded-xl border bg-card pl-7 pr-3 text-sm outline-none ring-primary/40 focus:ring-2"
            aria-label="Monthly income"
          />
        </div>
        <Button type="submit" className="h-10 rounded-xl" disabled={!paise || update.isPending}>
          Save
        </Button>
        <Button type="button" variant="ghost" className="h-10 rounded-xl" onClick={() => update.mutate({ onboarded: true })}>
          Skip
        </Button>
      </form>
    </Card>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <div className="flex items-end justify-between pb-4 pt-2 md:pt-6">
        <div className="space-y-2">
          <div className="h-3 w-28 animate-pulse rounded bg-muted" />
          <div className="h-7 w-36 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-10 w-40 animate-pulse rounded-full bg-muted" />
      </div>
      <div className="h-52 animate-pulse rounded-3xl bg-muted" />
      <div className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton className="col-span-2 md:col-span-1" />
      </div>
      <CardSkeleton className="mt-8" lines={4} />
      <div className="mt-8">
        <ListSkeleton rows={4} />
      </div>
    </div>
  );
}
