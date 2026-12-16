"use client";

import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { WEEKDAY_LABELS, shortDate } from "@/lib/dates";
import { formatCompact, formatMoney } from "@/lib/money";
import type { TrendPoint } from "@/lib/stats";
import { cn } from "@/lib/utils";

const AXIS = { fontSize: 11, fill: "var(--muted-foreground)" };

function TooltipBox({ title, rows }: { title?: string; rows: { label: string; value: number; color: string }[] }) {
  return (
    <div className="min-w-36 rounded-xl bg-popover px-3 py-2 text-xs shadow-lift ring-1 ring-foreground/[0.06]">
      {title && <p className="mb-1.5 font-semibold">{title}</p>}
      {rows.map((r) => (
        <div key={r.label} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="size-2 rounded-full" style={{ background: r.color }} />
            {r.label}
          </span>
          <span className="font-medium tabular-nums text-foreground">{formatMoney(r.value)}</span>
        </div>
      ))}
    </div>
  );
}

export function Legend({ items, className }: { items: { label: string; color: string }[]; className?: string }) {
  return (
    <div className={cn("flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground", className)}>
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="size-2.5 rounded-full" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

const SERIES = [
  { key: "income", label: "Income", color: "var(--series-income)" },
  { key: "expense", label: "Expenses", color: "var(--series-expense)" },
  { key: "investment", label: "Investments", color: "var(--series-invest)" },
] as const;

/** Income vs expenses vs investments over months (one y-axis, 2px lines). */
export function TrendChart({ data, height = 240 }: { data: TrendPoint[]; height?: number }) {
  return (
    <div>
      <Legend items={SERIES.map((s) => ({ label: s.label, color: s.color }))} className="mb-3" />
      <div style={{ height }} role="img" aria-label="Monthly income, expenses and investments trend">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--grid)" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval="preserveStartEnd" />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} width={52} tickFormatter={(v: number) => formatCompact(v)} />
            <Tooltip
              cursor={{ stroke: "var(--muted-foreground)", strokeWidth: 1, strokeOpacity: 0.4 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={String(label)}
                    rows={SERIES.map((s) => ({
                      label: s.label,
                      value: Number(payload.find((p) => p.dataKey === s.key)?.value ?? 0),
                      color: s.color,
                    }))}
                  />
                ) : null
              }
            />
            {SERIES.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                dot={false}
                activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
                isAnimationActive
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export interface DonutSlice {
  id: string;
  label: string;
  value: number;
  color: string;
}

/** Share-of-total donut with a legend list (identity never relies on color alone). */
export function Donut({
  data,
  centerLabel,
  centerValue,
  height = 200,
  onSelect,
}: {
  data: DonutSlice[];
  centerLabel: string;
  centerValue: number;
  height?: number;
  onSelect?: (id: string) => void;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  // Fold the long tail into "Other" so the ring stays legible.
  const top = data.slice(0, 7);
  const rest = data.slice(7).reduce((s, d) => s + d.value, 0);
  const slices = rest > 0 ? [...top, { id: "__other", label: "Other", value: rest, color: "#94a3b8" }] : top;
  const focus = slices.find((s) => s.id === hover);

  return (
    <div className="grid items-center gap-6 sm:grid-cols-[minmax(0,220px)_1fr]">
      <div className="relative mx-auto w-full max-w-[220px]" style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={slices}
              dataKey="value"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              stroke="var(--card)"
              strokeWidth={2}
              cornerRadius={4}
              paddingAngle={1}
              onMouseEnter={(_, i) => setHover(slices[i]?.id ?? null)}
              onMouseLeave={() => setHover(null)}
              onClick={(_, i) => slices[i] && slices[i].id !== "__other" && onSelect?.(slices[i].id)}
              isAnimationActive
            >
              {slices.map((s) => (
                <Cell key={s.id} fill={s.color} opacity={hover && hover !== s.id ? 0.35 : 1} className="cursor-pointer outline-none" />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-xs text-muted-foreground">{focus ? focus.label : centerLabel}</span>
          <span className="text-lg font-bold tracking-tight">{formatMoney(focus ? focus.value : centerValue)}</span>
          {focus && total > 0 && (
            <span className="text-xs text-muted-foreground">{Math.round((focus.value / total) * 100)}%</span>
          )}
        </div>
      </div>
      <ul className="space-y-1">
        {slices.map((s) => (
          <li key={s.id}>
            <button
              type="button"
              onMouseEnter={() => setHover(s.id)}
              onMouseLeave={() => setHover(null)}
              onFocus={() => setHover(s.id)}
              onBlur={() => setHover(null)}
              onClick={() => s.id !== "__other" && onSelect?.(s.id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition-colors",
                hover === s.id && "bg-muted",
              )}
            >
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="flex-1 truncate text-left">{s.label}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {total ? Math.round((s.value / total) * 100) : 0}%
              </span>
              <span className="w-24 text-right font-medium tabular-nums">{formatMoney(s.value)}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export interface BudgetBarDatum {
  name: string;
  recommended: number;
  actual: number;
}

/** Side-by-side recommended vs actual per category (horizontal bars, ≤ 12px each). */
export function BudgetVsActualChart({ data }: { data: BudgetBarDatum[] }) {
  const height = Math.max(160, data.length * 44 + 30);
  return (
    <div>
      <Legend
        items={[
          { label: "Recommended", color: "var(--muted-foreground)" },
          { label: "Actual", color: "var(--series-invest)" },
        ]}
        className="mb-3"
      />
      <div style={{ height }} role="img" aria-label="Recommended versus actual spend by category">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }} barGap={2} barCategoryGap="28%">
            <CartesianGrid horizontal={false} stroke="var(--grid)" />
            <XAxis type="number" tick={AXIS} tickLine={false} axisLine={false} tickFormatter={(v: number) => formatCompact(v)} />
            <YAxis type="category" dataKey="name" tick={AXIS} tickLine={false} axisLine={false} width={92} />
            <Tooltip
              cursor={{ fill: "var(--muted)", opacity: 0.5 }}
              content={({ active, payload, label }) =>
                active && payload?.length ? (
                  <TooltipBox
                    title={String(label)}
                    rows={[
                      { label: "Recommended", value: Number(payload[0]?.payload.recommended ?? 0), color: "var(--muted-foreground)" },
                      { label: "Actual", value: Number(payload[0]?.payload.actual ?? 0), color: "var(--series-invest)" },
                    ]}
                  />
                ) : null
              }
            />
            <Bar dataKey="recommended" fill="var(--muted-foreground)" fillOpacity={0.35} radius={[0, 4, 4, 0]} maxBarSize={12} />
            <Bar dataKey="actual" fill="var(--series-invest)" radius={[0, 4, 4, 0]} maxBarSize={12} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** GitHub-style calendar heatmap of daily spend (single-hue sequential ramp). */
export function SpendHeatmap({
  cols,
  max,
}: {
  cols: { date: string; amount: number; future: boolean }[][];
  max: number;
}) {
  const [hover, setHover] = useState<{ date: string; amount: number } | null>(null);
  const level = (a: number) => (a <= 0 || max <= 0 ? 0 : Math.min(4, Math.ceil((a / max) * 4)));
  const OPACITY = [0, 0.22, 0.45, 0.7, 1];
  return (
    <div>
      <div
        className="grid grid-rows-7 gap-[3px]"
        style={{ gridTemplateColumns: `auto repeat(${cols.length}, minmax(0, 1fr))` }}
      >
        {WEEKDAY_LABELS.map((d, i) => (
          <span
            key={d}
            style={{ gridColumn: 1, gridRow: i + 1 }}
            className="flex items-center pr-1.5 text-[10px] leading-none text-muted-foreground"
          >
            {i % 2 === 0 ? d : ""}
          </span>
        ))}
        {cols.map((col, ci) =>
            col.map((cell, ri) => (
              <button
                type="button"
                key={cell.date}
                style={{ gridColumn: ci + 2, gridRow: ri + 1 }}
                onMouseEnter={() => setHover(cell)}
                onFocus={() => setHover(cell)}
                onMouseLeave={() => setHover(null)}
                onClick={() => setHover(cell)}
                disabled={cell.future}
                aria-label={`${shortDate(cell.date)}: ${formatMoney(cell.amount)}`}
                className={cn(
                  "relative aspect-square w-full rounded-[4px] bg-muted outline-none ring-foreground/50 focus-visible:ring-2",
                  cell.future && "opacity-30",
                )}
              >
                {level(cell.amount) > 0 && (
                  <span className="absolute inset-0 rounded-[4px] bg-primary" style={{ opacity: OPACITY[level(cell.amount)] }} />
                )}
              </button>
            )),
          )}
      </div>
      <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
        <span className="min-h-4">
          {hover ? (
            <>
              <b className="text-foreground">{shortDate(hover.date)}</b> · {hover.amount ? formatMoney(hover.amount) : "No spend"}
            </>
          ) : (
            "Tap a day for details"
          )}
        </span>
        <span className="flex items-center gap-1">
          Less
          {OPACITY.map((o, i) => (
            <span key={i} className="relative size-2.5 rounded-[3px] bg-muted">
              {o > 0 && <span className="absolute inset-0 rounded-[3px] bg-primary" style={{ opacity: o }} />}
            </span>
          ))}
          More
        </span>
      </div>
    </div>
  );
}

/** Average spend per weekday (single series → no legend box). */
export function WeekdayBars({ data }: { data: { weekday: number; average: number }[] }) {
  const max = Math.max(1, ...data.map((d) => d.average));
  const peak = data.reduce((a, b) => (b.average > a.average ? b : a), data[0]);
  return (
    <div className="flex h-28 items-end gap-2">
      {data.map((d) => (
        <div key={d.weekday} className="group flex flex-1 flex-col items-center gap-1" title={`${WEEKDAY_LABELS[d.weekday]}: ${formatMoney(d.average)} avg`}>
          <span className={cn("text-[10px] tabular-nums text-muted-foreground opacity-0 transition group-hover:opacity-100", d === peak && "opacity-100")}>
            {formatCompact(d.average)}
          </span>
          <div className="flex h-20 w-full items-end justify-center">
            <div
              className={cn("w-full max-w-6 rounded-t-[4px]", d === peak ? "bg-primary" : "bg-primary/35")}
              style={{ height: `${Math.max(3, (d.average / max) * 100)}%` }}
            />
          </div>
          <span className="text-[10px] text-muted-foreground">{WEEKDAY_LABELS[d.weekday][0]}</span>
        </div>
      ))}
    </div>
  );
}
