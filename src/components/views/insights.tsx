"use client";

import { ChartNoAxesColumn, Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useMonth } from "@/client/month-context";
import { useMeta, useTxns } from "@/client/queries";
import { CategoryAvatar } from "@/components/category-avatar";
import { Donut, SpendHeatmap, TrendChart, WeekdayBars } from "@/components/charts/charts";
import { Delta } from "@/components/money";
import { MonthSwitcher, PageHeader, SectionTitle } from "@/components/page-header";
import { CardSkeleton, EmptyState, ErrorState } from "@/components/states";
import { Card } from "@/components/ui/card";
import { addDays, getPeriod, monthLabel, shiftMonthKey, WEEKDAY_LABELS } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { categoryRows, change, generateInsights, heatmapGrid, monthlyTrend, weekdaySpend } from "@/lib/stats";
import { cn } from "@/lib/utils";

export function InsightsView() {
  const meta = useMeta();
  const tq = useTxns();
  const m = useMonth();
  const router = useRouter();
  const [range, setRange] = useState<6 | 12>(6);

  const d = useMemo(() => {
    if (!meta.data || !tq.data) return null;
    const txns = tq.data;
    const { categories, budgets } = meta.data;
    const trend = monthlyTrend(txns, m.key, m.resetDay, range);
    const rows = categoryRows(txns, categories, budgets, m.key, m.resetDay);
    const spent = rows.reduce((s, r) => s + r.spent, 0);
    const prevSpent = rows.reduce((s, r) => s + r.previous, 0);
    const insights = generateInsights({ txns, categories, key: m.key, resetDay: m.resetDay, today: m.today, format: (p) => formatMoney(p) });
    const heatEnd = m.isCurrent ? m.today : addDays(m.period.end, -1);
    const heat = heatmapGrid(txns, heatEnd, 12);
    const wdFrom = getPeriod(shiftMonthKey(m.key, -2), m.resetDay).start;
    const wd = weekdaySpend(txns, wdFrom, m.isCurrent ? addDays(m.today, 1) : m.period.end);
    return { trend, rows, spent, prevSpent, insights, heat, wd, hasAny: txns.length > 0 };
  }, [meta.data, tq.data, m.key, m.resetDay, m.today, m.isCurrent, m.period.end, range]);

  if (meta.isError || tq.isError) return <ErrorState error={meta.error ?? tq.error} onRetry={() => tq.refetch()} className="mt-16" />;

  return (
    <div>
      <PageHeader title="Insights" actions={<MonthSwitcher />} />
      {!d ? (
        <div className="space-y-3">
          <CardSkeleton lines={3} />
          <CardSkeleton className="h-72" />
          <CardSkeleton className="h-64" />
        </div>
      ) : !d.hasAny ? (
        <Card>
          <EmptyState
            icon={ChartNoAxesColumn}
            title="Insights appear as you log"
            body="Add a few days of expenses and we'll spot trends, heavy days and categories creeping up."
          />
        </Card>
      ) : (
        <>
          {d.insights.length > 0 && (
            <div className="no-scrollbar -mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 md:mx-0 md:grid md:grid-cols-2 md:px-0 lg:grid-cols-3">
              {d.insights.map((i) => (
                <div
                  key={i.id}
                  className={cn(
                    "w-[78%] shrink-0 snap-start rounded-2xl p-4 md:w-auto",
                    i.tone === "good" ? "bg-success-soft" : i.tone === "bad" ? "bg-coral-soft" : "bg-card shadow-soft ring-1 ring-foreground/[0.05]",
                  )}
                >
                  <div className="flex items-center gap-2">
                    {i.tone === "good" ? (
                      <TrendingDown className="size-4 text-success" />
                    ) : i.tone === "bad" ? (
                      <TrendingUp className="size-4 text-coral" />
                    ) : (
                      <Lightbulb className="size-4 text-amber" />
                    )}
                    <p className="text-sm font-semibold">{i.title}</p>
                  </div>
                  <p className="mt-1.5 text-sm text-muted-foreground">{i.body}</p>
                </div>
              ))}
            </div>
          )}

          <SectionTitle
            action={
              <div className="flex rounded-full bg-muted p-0.5 text-xs font-medium">
                {([6, 12] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setRange(r)}
                    className={cn("rounded-full px-3 py-1", range === r ? "bg-card shadow-soft" : "text-muted-foreground")}
                    aria-pressed={range === r}
                  >
                    {r}M
                  </button>
                ))}
              </div>
            }
          >
            Trend
          </SectionTitle>
          <Card>
            <div className="px-5">
              <TrendChart data={d.trend} />
            </div>
          </Card>

          <div className="grid gap-x-4 lg:grid-cols-2">
            <div>
              <SectionTitle>Spending by category</SectionTitle>
              <Card>
                <div className="px-5">
                  {d.spent > 0 ? (
                    <Donut
                      data={d.rows
                        .filter((r) => r.spent > 0)
                        .map((r) => ({ id: r.category.id, label: r.category.name, value: r.spent, color: r.category.color }))}
                      centerLabel={monthLabel(m.key)}
                      centerValue={d.spent}
                      onSelect={(id) => router.push(`/categories?c=${id}`)}
                    />
                  ) : (
                    <p className="py-8 text-center text-sm text-muted-foreground">No expenses in {monthLabel(m.key)}.</p>
                  )}
                </div>
              </Card>
            </div>
            <div>
              <SectionTitle>Top 3 categories</SectionTitle>
              <div className="space-y-3">
                {d.rows
                  .filter((r) => r.spent > 0)
                  .slice(0, 3)
                  .map((r, i) => (
                    <Card key={r.category.id} className="flex-row items-center gap-3 px-5 py-4">
                      <span className="w-4 text-sm font-bold text-muted-foreground">{i + 1}</span>
                      <CategoryAvatar category={r.category} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{r.category.name}</p>
                        <p className="text-xs text-muted-foreground">{d.spent ? Math.round((r.spent / d.spent) * 100) : 0}% of spending</p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold tabular-nums">{formatMoney(r.spent)}</p>
                        <Delta value={change(r.spent, r.previous)} invert />
                      </div>
                    </Card>
                  ))}
                {d.spent === 0 && <p className="text-sm text-muted-foreground">Nothing yet this month.</p>}
              </div>
            </div>
          </div>

          <SectionTitle>Month over month</SectionTitle>
          <Card className="gap-0 py-0">
            <table className="w-full text-sm">
              <caption className="sr-only">Spending per category compared with the previous month</caption>
              <thead>
                <tr className="border-b text-xs text-muted-foreground">
                  <th className="px-5 py-3 text-left font-medium">Category</th>
                  <th className="px-2 py-3 text-right font-medium">{monthLabel(shiftMonthKey(m.key, -1)).split(" ")[0]}</th>
                  <th className="px-2 py-3 text-right font-medium">{monthLabel(m.key).split(" ")[0]}</th>
                  <th className="px-5 py-3 text-right font-medium">Change</th>
                </tr>
              </thead>
              <tbody>
                {d.rows
                  .filter((r) => r.spent > 0 || r.previous > 0)
                  .map((r) => (
                    <tr key={r.category.id} className="border-b last:border-0">
                      <td className="px-5 py-2.5">
                        <span className="flex items-center gap-2">
                          <span className="size-2 rounded-full" style={{ background: r.category.color }} />
                          {r.category.name}
                        </span>
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-muted-foreground">{formatMoney(r.previous)}</td>
                      <td className="px-2 py-2.5 text-right font-medium tabular-nums">{formatMoney(r.spent)}</td>
                      <td className="px-5 py-2.5 text-right">
                        <Delta value={change(r.spent, r.previous)} invert />
                      </td>
                    </tr>
                  ))}
                <tr className="bg-muted/40 font-semibold">
                  <td className="px-5 py-3">Total</td>
                  <td className="px-2 py-3 text-right tabular-nums">{formatMoney(d.prevSpent)}</td>
                  <td className="px-2 py-3 text-right tabular-nums">{formatMoney(d.spent)}</td>
                  <td className="px-5 py-3 text-right">
                    <Delta value={change(d.spent, d.prevSpent)} invert />
                  </td>
                </tr>
              </tbody>
            </table>
          </Card>

          <div className="grid gap-x-4 lg:grid-cols-[3fr_2fr]">
            <div>
              <SectionTitle>Daily spending · last 12 weeks</SectionTitle>
              <Card>
                <div className="px-5">
                  <SpendHeatmap cols={d.heat.cols} max={d.heat.max} />
                </div>
              </Card>
            </div>
            <div>
              <SectionTitle>Average by weekday</SectionTitle>
              <Card>
                <div className="px-5">
                  <WeekdayBars data={d.wd} />
                  <p className="mt-3 text-xs text-muted-foreground">
                    {(() => {
                      const peak = d.wd.reduce((a, b) => (b.average > a.average ? b : a), d.wd[0]);
                      return peak.average > 0
                        ? `${WEEKDAY_LABELS[peak.weekday]} is your priciest day — ${formatMoney(peak.average)} on average (last 3 months).`
                        : "Not enough data yet.";
                    })()}
                  </p>
                </div>
              </Card>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
