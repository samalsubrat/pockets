"use client";

import { Flame, Lock, Target } from "lucide-react";
import { useMemo, useState } from "react";
import { useMonth } from "@/client/month-context";
import { useMeta, useTxns, useUpdateSettings } from "@/client/queries";
import { CountUp } from "@/components/money";
import { MonthSwitcher, PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { BADGES } from "@/lib/badges";
import { friendlyDate, monthLabel } from "@/lib/dates";
import { CategoryIcon } from "@/lib/icons";
import { formatMoney, paiseToRupeeString, parseMoney } from "@/lib/money";
import { loggingStreak, totalsFor, underBudgetStreak } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { BudgetBar } from "./budget-bar";

export function GoalsView() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const update = useUpdateSettings();
  const [goalInput, setGoalInput] = useState<string | null>(null);

  const d = useMemo(() => {
    if (!meta.data || !tq.data) return null;
    const t = totalsFor(tq.data, m.period);
    const saved = Math.max(0, t.income - t.expense);
    return {
      saved,
      invested: t.investment,
      logStreak: loggingStreak(tq.data, m.today),
      budgetStreak: underBudgetStreak({
        txns: tq.data,
        budgets: meta.data.budgets,
        monthlyIncome: meta.data.settings.monthlyIncome,
        currentKey: m.currentKey,
        resetDay: m.resetDay,
        maxMonths: 12,
      }),
    };
  }, [meta.data, tq.data, m.period, m.today, m.currentKey, m.resetDay]);

  if (meta.isError || tq.isError) return <ErrorState error={meta.error ?? tq.error} onRetry={() => meta.refetch()} className="mt-16" />;
  if (!meta.data || !d)
    return (
      <div>
        <PageHeader title="Goals & badges" />
        <CardSkeleton lines={3} />
      </div>
    );

  const goal = meta.data.settings.savingsGoal;
  const earned = new Map(meta.data.badges.map((b) => [b.code, b.earnedAt]));
  const income = meta.data.settings.monthlyIncome;
  const editing = goalInput !== null;

  return (
    <div>
      <PageHeader title="Goals & badges" actions={<MonthSwitcher className="hidden sm:flex" />} />

      <Card className="gap-4">
        <div className="flex items-start justify-between gap-3 px-5">
          <div>
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Target className="size-4 text-primary" /> Monthly savings goal · {monthLabel(m.key)}
            </p>
            <CountUp value={d.saved} className="mt-1 block text-4xl font-bold tracking-tight" />
            <p className="text-sm text-muted-foreground">
              saved{goal ? ` of ${formatMoney(goal)}` : ""} (income − expenses)
            </p>
          </div>
          {!editing && (
            <Button variant="outline" className="rounded-full" onClick={() => setGoalInput(goal ? paiseToRupeeString(goal) : "")}>
              {goal ? "Edit goal" : "Set goal"}
            </Button>
          )}
        </div>
        {editing && (
          <form
            className="flex flex-wrap gap-2 px-5"
            onSubmit={(e) => {
              e.preventDefault();
              const p = goalInput.trim() ? parseMoney(goalInput) : null;
              update.mutate({ savingsGoal: p }, { onSuccess: () => setGoalInput(null) });
            }}
          >
            <div className="relative flex-1">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground">₹</span>
              <input
                autoFocus
                inputMode="decimal"
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value.replace(/[^\d.,]/g, ""))}
                className="h-10 w-full rounded-xl border bg-background pl-7 pr-3 text-sm outline-none ring-primary/40 focus:ring-2"
                aria-label="Savings goal"
                placeholder="15,000"
              />
            </div>
            {income ? (
              <Button type="button" variant="ghost" className="rounded-xl" onClick={() => setGoalInput(paiseToRupeeString(Math.round(income * 0.2)))}>
                20% of income
              </Button>
            ) : null}
            <Button type="submit" className="rounded-xl">
              Save
            </Button>
          </form>
        )}
        {goal ? (
          <div className="px-5">
            <BudgetBar spent={d.saved} budget={goal} mode="goal" />
            <p className="mt-2 text-xs text-muted-foreground">
              {d.saved >= goal
                ? "Goal reached — brilliant! 🎉"
                : `${formatMoney(goal - d.saved)} to go. ${d.invested ? `You also invested ${formatMoney(d.invested)} this month.` : ""}`}
            </p>
          </div>
        ) : null}
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card className="flex-row items-center gap-3 px-4 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-amber-soft text-amber">
            <Flame className="size-5" />
          </span>
          <div>
            <p className="text-xl font-bold leading-none tabular-nums">{d.logStreak}</p>
            <p className="mt-1 text-xs text-muted-foreground">day logging streak</p>
          </div>
        </Card>
        <Card className="flex-row items-center gap-3 px-4 py-4">
          <span className="grid size-10 place-items-center rounded-xl bg-success-soft text-success">
            <Target className="size-5" />
          </span>
          <div>
            <p className="text-xl font-bold leading-none tabular-nums">{d.budgetStreak}</p>
            <p className="mt-1 text-xs text-muted-foreground">months under budget</p>
          </div>
        </Card>
      </div>

      <SectionTitle>
        Badges · {earned.size}/{BADGES.length}
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {BADGES.map((b) => {
          const at = earned.get(b.code);
          return (
            <div
              key={b.code}
              className={cn(
                "flex flex-col items-center rounded-2xl bg-card p-4 text-center shadow-soft ring-1 ring-foreground/[0.05]",
                !at && "opacity-60",
              )}
            >
              <div
                className={cn("relative grid size-14 place-items-center rounded-full", !at && "grayscale")}
                style={{ background: `color-mix(in oklab, ${b.color} 18%, transparent)`, color: b.color }}
              >
                <CategoryIcon icon={b.icon} className="size-7" />
                {!at && (
                  <span className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full bg-muted text-muted-foreground ring-2 ring-card">
                    <Lock className="size-3" />
                  </span>
                )}
              </div>
              <p className="mt-3 text-sm font-semibold">{b.title}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{b.description}</p>
              {at && <p className="mt-2 text-[11px] font-medium text-primary">Earned {friendlyDate(at.slice(0, 10))}</p>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
