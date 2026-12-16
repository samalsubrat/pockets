"use client";

import { Plus, TrendingUp } from "lucide-react";
import { useMemo, useState } from "react";
import { useAddEntry } from "@/client/add-entry-context";
import { useCategoryMap, useDeleteWithUndo } from "@/client/hooks";
import { useMonth } from "@/client/month-context";
import { useMeta, useTxns } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { Donut } from "@/components/charts/charts";
import { CountUp } from "@/components/money";
import { MonthSwitcher, PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { TxnRow } from "@/components/txn-row";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { monthLabel } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { investmentSummary } from "@/lib/stats";
import { cn } from "@/lib/utils";

export function InvestmentsView() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const cats = useCategoryMap();
  const { open } = useAddEntry();
  const del = useDeleteWithUndo();
  const [scope, setScope] = useState<"month" | "all">("all");

  const d = useMemo(() => {
    if (!meta.data || !tq.data) return null;
    const s = investmentSummary(tq.data, m.period);
    const before = meta.data.investBefore ?? {};
    const byCatAll = new Map(s.byCatAll);
    let all = s.all;
    for (const [cid, amt] of Object.entries(before)) {
      byCatAll.set(cid, (byCatAll.get(cid) ?? 0) + amt);
      all += amt;
    }
    const types = meta.data.categories.filter((c) => c.type === "INVESTMENT" && (!c.archived || byCatAll.has(c.id)));
    const recent = tq.data.filter((t) => t.type === "INVESTMENT").slice(0, 20);
    return { month: s.month, all, byCatMonth: s.byCatMonth, byCatAll, types, recent };
  }, [meta.data, tq.data, m.period]);

  if (meta.isError || tq.isError) return <ErrorState error={meta.error ?? tq.error} onRetry={() => tq.refetch()} className="mt-16" />;

  const addBtn = (
    <Button className="rounded-full" onClick={() => open({ prefill: { type: "INVESTMENT" } })}>
      <Plus /> Add
    </Button>
  );

  return (
    <div>
      <PageHeader title="Investments" actions={<MonthSwitcher className="hidden sm:flex" />} />
      <MonthSwitcher className="mb-4 w-fit sm:hidden" />
      {!d ? (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <CardSkeleton />
            <CardSkeleton />
          </div>
          <CardSkeleton className="h-64" />
        </div>
      ) : d.all === 0 ? (
        <Card>
          <EmptyState
            icon={TrendingUp}
            title="Start tracking your investments"
            body="Log SIPs, stocks, mutual funds, FDs, gold or crypto to see where your money is working."
            action={addBtn}
          />
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Card className="gap-1 py-4">
              <p className="px-4 text-xs font-medium text-muted-foreground">{monthLabel(m.key)}</p>
              <CountUp value={d.month} className="block px-4 text-2xl font-bold tracking-tight" />
            </Card>
            <Card className="gap-1 bg-gradient-to-br from-blue-500/10 to-transparent py-4">
              <p className="px-4 text-xs font-medium text-muted-foreground">All time</p>
              <CountUp value={d.all} className="block px-4 text-2xl font-bold tracking-tight" />
            </Card>
          </div>

          <SectionTitle
            action={
              <div className="flex rounded-full bg-muted p-0.5 text-xs font-medium">
                {(["month", "all"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setScope(s)}
                    className={cn("rounded-full px-3 py-1", scope === s ? "bg-card shadow-soft" : "text-muted-foreground")}
                    aria-pressed={scope === s}
                  >
                    {s === "month" ? "This month" : "All time"}
                  </button>
                ))}
              </div>
            }
          >
            By type
          </SectionTitle>
          <Card>
            <div className="px-5">
              {(() => {
                const src = scope === "month" ? d.byCatMonth : d.byCatAll;
                const slices = d.types
                  .map((c) => ({ id: c.id, label: c.name, value: src.get(c.id) ?? 0, color: c.color }))
                  .filter((s) => s.value > 0)
                  .sort((a, b) => b.value - a.value);
                return slices.length ? (
                  <Donut data={slices} centerLabel={scope === "month" ? monthLabel(m.key) : "All time"} centerValue={scope === "month" ? d.month : d.all} />
                ) : (
                  <p className="py-8 text-center text-sm text-muted-foreground">No investments in {monthLabel(m.key)}.</p>
                );
              })()}
            </div>
          </Card>

          <SectionTitle>Types</SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {d.types.map((c) => (
              <button
                key={c.id}
                onClick={() => open({ prefill: { type: "INVESTMENT", categoryId: c.id } })}
                className="flex items-center gap-3 rounded-2xl bg-card p-4 text-left shadow-soft ring-1 ring-foreground/[0.05] transition hover:shadow-lift"
              >
                <CategoryAvatar category={c} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatMoney(d.byCatMonth.get(c.id) ?? 0)} this month
                  </p>
                </div>
                <p className="font-semibold tabular-nums">{formatMoney(d.byCatAll.get(c.id) ?? 0)}</p>
              </button>
            ))}
          </div>

          <SectionTitle action={addBtn}>Recent</SectionTitle>
          <div className="space-y-0.5">
            {d.recent.map((t) => (
              <TxnRow key={t.id} txn={t} category={cats.get(t.categoryId)} onEdit={(edit) => open({ edit })} onDelete={(x) => del([x])} />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
