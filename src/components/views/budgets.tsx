"use client";

import { Copy, PiggyBank, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { api } from "@/client/api";
import { useMonth } from "@/client/month-context";
import { useMeta, useMetaMutation, useTxns } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { BudgetVsActualChart } from "@/components/charts/charts";
import { MonthSwitcher, PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, ErrorState } from "@/components/states";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { monthLabel, shiftMonthKey } from "@/lib/dates";
import { formatMoney, paiseToRupeeString, parseMoney } from "@/lib/money";
import { categoryRows, suggest503020 } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { BudgetBar } from "./budget-bar";

export function BudgetsView() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [draftKey, setDraftKey] = useState(m.key);
  if (draftKey !== m.key) {
    setDraftKey(m.key);
    setDraft({});
  }

  const rows = useMemo(
    () => (meta.data && tq.data ? categoryRows(tq.data, meta.data.categories, meta.data.budgets, m.key, m.resetDay) : null),
    [meta.data, tq.data, m.key, m.resetDay],
  );
  const income = meta.data?.settings.monthlyIncome ?? 0;
  const prevKey = shiftMonthKey(m.key, -1);
  const prevHasBudgets = meta.data?.budgets.some((b) => b.month === prevKey) ?? false;

  const save = useMetaMutation(
    (items: { categoryId: string; amount: number }[]) => api("/api/budgets", { method: "PUT", json: { month: m.key, items } }),
    { success: "Budgets saved" },
  );
  const copy = useMetaMutation(
    () => api<{ copied: number }>("/api/budgets/copy", { method: "POST", json: { from: prevKey, to: m.key } }),
    { success: (r) => `Copied ${r.copied} budget${r.copied === 1 ? "" : "s"} from ${monthLabel(prevKey)}` },
  );

  if (meta.isError || tq.isError) return <ErrorState error={meta.error ?? tq.error} onRetry={() => meta.refetch()} className="mt-16" />;

  const dirty = Object.keys(draft).length > 0;
  const valueFor = (id: string, budget: number | undefined) => draft[id] ?? (budget ? paiseToRupeeString(budget) : "");
  const totalBudget = rows?.reduce((s, r) => s + (parseMoney(valueFor(r.category.id, r.budget)) ?? 0), 0) ?? 0;
  const totalSpent = rows?.reduce((s, r) => s + r.spent, 0) ?? 0;

  const autoSuggest = () => {
    if (!meta.data || !income) {
      toast.error("Set your monthly income in Profile first");
      return;
    }
    const s = suggest503020(meta.data.categories, income);
    save.mutate([...s.entries()].map(([categoryId, amount]) => ({ categoryId, amount })), {
      onSuccess: () => {
        setDraft({});
        toast.success("Budgets set with the 50/30/20 rule", {
          description: `Needs 50% · Wants 30% · Save 20% of ${formatMoney(income)}`,
        });
      },
    });
  };

  const saveDraft = () => {
    const items = Object.entries(draft).map(([categoryId, v]) => ({ categoryId, amount: Math.max(0, parseMoney(v) ?? 0) }));
    save.mutate(items, { onSuccess: () => setDraft({}) });
  };

  return (
    <div>
      <PageHeader title="Budgets" subtitle="Recommended spends" actions={<MonthSwitcher className="hidden sm:flex" />} />
      <MonthSwitcher className="mb-4 w-fit sm:hidden" />

      {!rows ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton className="h-80" />
        </div>
      ) : (
        <>
          <Card className="gap-4">
            <div className="flex flex-wrap items-end justify-between gap-3 px-5">
              <div>
                <p className="text-sm text-muted-foreground">Spent of recommended</p>
                <p className="text-2xl font-bold tracking-tight tabular-nums">
                  {formatMoney(totalSpent)}
                  <span className="text-base font-medium text-muted-foreground"> / {formatMoney(totalBudget)}</span>
                </p>
                {income > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {Math.round((totalBudget / income) * 100)}% of your {formatMoney(income)} income is budgeted
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" className="rounded-full" onClick={autoSuggest} disabled={save.isPending}>
                  <Wand2 /> Auto-suggest 50/30/20
                </Button>
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() => copy.mutate(undefined)}
                  disabled={!prevHasBudgets || copy.isPending}
                  title={prevHasBudgets ? undefined : `No budgets in ${monthLabel(prevKey)}`}
                >
                  <Copy /> Copy last month
                </Button>
              </div>
            </div>
            {totalBudget > 0 && (
              <div className="px-5">
                <BudgetBar spent={totalSpent} budget={totalBudget} />
              </div>
            )}
            {!income && (
              <p className="mx-5 rounded-xl bg-muted/60 p-3 text-xs text-muted-foreground">
                <Sparkles className="mr-1 inline size-3.5 text-primary" />
                Add your monthly income in{" "}
                <Link href="/profile" className="font-medium text-primary">
                  Profile
                </Link>{" "}
                to get one-tap 50/30/20 suggestions.
              </p>
            )}
          </Card>

          {rows.some((r) => r.budget || r.spent) && (
            <>
              <SectionTitle>Recommended vs actual</SectionTitle>
              <Card>
                <div className="px-5">
                  <BudgetVsActualChart
                    data={rows
                      .filter((r) => r.budget || r.spent)
                      .map((r) => ({ name: r.category.name, recommended: r.budget ?? 0, actual: r.spent }))}
                  />
                </div>
              </Card>
            </>
          )}

          <SectionTitle>Per category · {monthLabel(m.key)}</SectionTitle>
          <Card className="gap-0 py-1">
            {rows.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-sm text-muted-foreground">
                <PiggyBank className="size-8" /> No expense categories yet.
              </div>
            ) : (
              rows.map((r) => {
                const v = valueFor(r.category.id, r.budget);
                const b = parseMoney(v) ?? 0;
                return (
                  <div key={r.category.id} className="flex items-center gap-3 border-b px-5 py-3.5 last:border-0">
                    <CategoryAvatar category={r.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-sm font-medium">{r.category.name}</span>
                        <span
                          className={cn(
                            "text-xs tabular-nums",
                            b && r.spent > b ? "font-semibold text-coral" : "text-muted-foreground",
                          )}
                        >
                          {formatMoney(r.spent)}
                          {b ? ` of ${formatMoney(b)}` : " spent"}
                        </span>
                      </div>
                      {b > 0 ? (
                        <BudgetBar spent={r.spent} budget={b} size="sm" className="mt-2" />
                      ) : (
                        <div className="mt-2 h-1.5 rounded-full bg-muted" />
                      )}
                    </div>
                    <div className="relative w-28 shrink-0">
                      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">₹</span>
                      <input
                        inputMode="decimal"
                        value={v}
                        placeholder="No limit"
                        onChange={(e) => setDraft((d) => ({ ...d, [r.category.id]: e.target.value.replace(/[^\d.,]/g, "") }))}
                        className="h-9 w-full rounded-xl border bg-background pl-6 pr-2 text-right text-sm tabular-nums outline-none ring-primary/40 focus:ring-2"
                        aria-label={`${r.category.name} budget`}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </Card>

          {dirty && (
            <div className="fixed inset-x-3 bottom-[calc(env(safe-area-inset-bottom)+80px)] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl bg-card p-2 pl-4 shadow-lift ring-1 ring-foreground/[0.06] md:bottom-8">
              <span className="flex-1 text-sm">Unsaved changes</span>
              <Button variant="ghost" className="rounded-xl" onClick={() => setDraft({})}>
                Discard
              </Button>
              <Button className="rounded-xl" onClick={saveDraft} disabled={save.isPending}>
                Save budgets
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
