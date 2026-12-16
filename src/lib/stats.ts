// Pure, client-and-server-safe aggregation logic. Everything works on integer paise.

import {
  addDays,
  diffDays,
  getPeriod,
  inPeriod,
  monthShort,
  periodKeyFor,
  shiftMonthKey,
  weekdayMon0,
  type Period,
} from "./dates";
import { shareForCategory, RULE_50_30_20 } from "./defaults";
import type { Budget, Category, DateStr, MonthKey, Txn, TxnType } from "./types";

export interface PeriodTotals {
  income: number;
  expense: number;
  investment: number;
  left: number;
  count: number;
  byCategory: Map<string, number>;
}

export function totalsFor(txns: Txn[], p: Period): PeriodTotals {
  const t: PeriodTotals = { income: 0, expense: 0, investment: 0, left: 0, count: 0, byCategory: new Map() };
  for (const x of txns) {
    if (!inPeriod(x.date, p)) continue;
    t.count++;
    if (x.type === "INCOME") t.income += x.amount;
    else if (x.type === "EXPENSE") t.expense += x.amount;
    else t.investment += x.amount;
    t.byCategory.set(x.categoryId, (t.byCategory.get(x.categoryId) ?? 0) + x.amount);
  }
  t.left = t.income - t.expense - t.investment;
  return t;
}

/** Relative change, or null when there's no baseline. */
export function change(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null;
  return (current - previous) / Math.abs(previous);
}

/** Budgets for a given period; map categoryId -> paise. */
export function budgetMap(budgets: Budget[], key: MonthKey) {
  const m = new Map<string, number>();
  for (const b of budgets) if (b.month === key) m.set(b.categoryId, b.amount);
  return m;
}

/**
 * Recommended total spend for a period: explicit category budgets if any were set,
 * otherwise the 50/30/20 "needs + wants" share (80%) of monthly income.
 */
export function recommendedSpend(
  budgets: Budget[],
  key: MonthKey,
  monthlyIncome: number | null,
  periodIncome = 0,
): { amount: number; source: "budgets" | "income" | "none" } {
  const bm = budgetMap(budgets, key);
  if (bm.size > 0) {
    let s = 0;
    for (const v of bm.values()) s += v;
    return { amount: s, source: "budgets" };
  }
  const income = monthlyIncome ?? periodIncome;
  if (income > 0) return { amount: Math.round(income * (RULE_50_30_20.needs + RULE_50_30_20.wants)), source: "income" };
  return { amount: 0, source: "none" };
}

export type HealthStatus = "under" | "on-track" | "over";

export interface BudgetHealth {
  status: HealthStatus;
  actual: number;
  recommended: number;
  /** what we'd expect to have spent by today at an even pace */
  expectedSoFar: number;
  elapsedFraction: number;
  remainingDays: number;
}

export function budgetHealth(actual: number, recommended: number, p: Period, today: DateStr): BudgetHealth {
  const elapsedDays = Math.min(p.days, Math.max(0, diffDays(today, p.start) + 1));
  const isPast = today >= p.end;
  const elapsedFraction = isPast ? 1 : elapsedDays / p.days;
  const remainingDays = isPast ? 0 : Math.max(1, diffDays(p.end, today));
  const expectedSoFar = Math.round(recommended * elapsedFraction);
  let status: HealthStatus;
  if (recommended <= 0) status = actual > 0 ? "over" : "under";
  else if (actual > recommended) status = "over";
  else if (isPast) status = actual <= recommended * 0.95 ? "under" : "on-track";
  else {
    const pace = expectedSoFar > 0 ? actual / expectedSoFar : 0;
    status = pace < 0.9 ? "under" : pace <= 1.1 ? "on-track" : "over";
  }
  return { status, actual, recommended, expectedSoFar, elapsedFraction, remainingDays };
}

/** "You can spend ₹850/day for the rest of the month" */
export function safeToSpendPerDay(opts: {
  recommended: number;
  expense: number;
  income: number;
  investment: number;
  remainingDays: number;
}) {
  const { recommended, expense, income, investment, remainingDays } = opts;
  const budgetLeft = recommended > 0 ? recommended - expense : Number.POSITIVE_INFINITY;
  const cashLeft = income > 0 ? income - expense - investment : Number.POSITIVE_INFINITY;
  const left = Math.min(budgetLeft, cashLeft);
  if (!Number.isFinite(left)) return null;
  // Whole rupees: "₹668/day" reads better than "₹668.93/day".
  return Math.max(0, Math.floor(left / Math.max(1, remainingDays) / 100) * 100);
}

/** Consecutive completed periods (most recent first) where spend stayed within the recommendation. */
export function underBudgetStreak(opts: {
  txns: Txn[];
  budgets: Budget[];
  monthlyIncome: number | null;
  currentKey: MonthKey;
  resetDay: number;
  maxMonths?: number;
  earliestDate?: DateStr;
}) {
  const { txns, budgets, monthlyIncome, currentKey, resetDay, maxMonths = 24, earliestDate } = opts;
  let streak = 0;
  for (let i = 1; i <= maxMonths; i++) {
    const key = shiftMonthKey(currentKey, -i);
    const p = getPeriod(key, resetDay);
    if (earliestDate && p.end <= earliestDate) break;
    const t = totalsFor(txns, p);
    if (t.count === 0) break;
    const rec = recommendedSpend(budgets, key, monthlyIncome, t.income);
    if (rec.amount <= 0 || t.expense > rec.amount) break;
    streak++;
  }
  return streak;
}

/** Consecutive days (ending today or yesterday) with at least one entry. */
export function loggingStreak(txns: Txn[], today: DateStr) {
  const days = new Set<string>();
  for (const t of txns) {
    days.add(t.date);
    if (t.createdAt) days.add(t.createdAt.slice(0, 10));
  }
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function savingsRate(income: number, expense: number) {
  if (income <= 0) return null;
  return (income - expense) / income;
}

// ───────────── Category level ─────────────

export type BarTone = "good" | "warn" | "over" | "none";

export function toneFor(spent: number, budget: number | undefined): BarTone {
  if (!budget || budget <= 0) return "none";
  const r = spent / budget;
  if (r > 1) return "over";
  if (r >= 0.8) return "warn";
  return "good";
}

export interface CategoryRow {
  category: Category;
  spent: number;
  budget: number | undefined;
  ratio: number;
  tone: BarTone;
  previous: number;
}

export function categoryRows(
  txns: Txn[],
  categories: Category[],
  budgets: Budget[],
  key: MonthKey,
  resetDay: number,
  type: TxnType = "EXPENSE",
): CategoryRow[] {
  const p = getPeriod(key, resetDay);
  const prev = getPeriod(shiftMonthKey(key, -1), resetDay);
  const cur = totalsFor(
    txns.filter((t) => t.type === type),
    p,
  ).byCategory;
  const last = totalsFor(
    txns.filter((t) => t.type === type),
    prev,
  ).byCategory;
  const bm = budgetMap(budgets, key);
  return categories
    .filter((c) => c.type === type && (!c.archived || (cur.get(c.id) ?? 0) > 0))
    .map((c) => {
      const spent = cur.get(c.id) ?? 0;
      const budget = bm.get(c.id);
      return {
        category: c,
        spent,
        budget,
        ratio: budget ? spent / budget : 0,
        tone: toneFor(spent, budget),
        previous: last.get(c.id) ?? 0,
      };
    })
    .sort((a, b) => b.spent - a.spent || (b.budget ?? 0) - (a.budget ?? 0));
}

/** One-tap 50/30/20 budget suggestions per expense category. */
export function suggest503020(categories: Category[], monthlyIncome: number) {
  const out = new Map<string, number>();
  for (const c of categories) {
    if (c.type !== "EXPENSE" || c.archived) continue;
    const share = shareForCategory(c.name);
    if (share > 0) out.set(c.id, roundTo(monthlyIncome * share, 100_00)); // nearest ₹100
  }
  return out;
}

export function roundTo(n: number, step: number) {
  return Math.round(n / step) * step;
}

/** Alerts at 80% and 100% of category budgets for the period. */
export function budgetAlerts(rows: CategoryRow[]) {
  return rows
    .filter((r) => r.budget && r.ratio >= 0.8)
    .map((r) => ({ ...r, level: r.ratio >= 1 ? (100 as const) : (80 as const) }))
    .sort((a, b) => b.ratio - a.ratio);
}

// ───────────── Insights ─────────────

export interface TrendPoint {
  key: MonthKey;
  label: string;
  income: number;
  expense: number;
  investment: number;
}

export function monthlyTrend(txns: Txn[], currentKey: MonthKey, resetDay: number, months: number): TrendPoint[] {
  const out: TrendPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const key = shiftMonthKey(currentKey, -i);
    const t = totalsFor(txns, getPeriod(key, resetDay));
    out.push({ key, label: monthShort(key), income: t.income, expense: t.expense, investment: t.investment });
  }
  return out;
}

/** Spend per weekday (Mon..Sun) as totals and per-day averages over the window. */
export function weekdaySpend(txns: Txn[], from: DateStr, to: DateStr) {
  const totals = Array(7).fill(0) as number[];
  const occurrences = Array(7).fill(0) as number[];
  const span = Math.max(0, diffDays(to, from));
  for (let i = 0; i < span; i++) occurrences[weekdayMon0(addDays(from, i))]++;
  for (const t of txns) {
    if (t.type !== "EXPENSE" || t.date < from || t.date >= to) continue;
    totals[weekdayMon0(t.date)] += t.amount;
  }
  return totals.map((total, i) => ({
    weekday: i,
    total,
    average: occurrences[i] ? Math.round(total / occurrences[i] / 100) * 100 : 0, // whole rupees
  }));
}

/** Calendar heatmap: weeks (columns) × weekdays (rows) of daily expense totals. */
export function heatmapGrid(txns: Txn[], today: DateStr, weeks = 12) {
  const byDay = new Map<string, number>();
  for (const t of txns) if (t.type === "EXPENSE") byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount);
  // start on the Monday `weeks-1` weeks before this week's Monday
  const thisMonday = addDays(today, -weekdayMon0(today));
  const start = addDays(thisMonday, -(weeks - 1) * 7);
  const cols: { date: DateStr; amount: number; future: boolean }[][] = [];
  let max = 0;
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      const amount = byDay.get(date) ?? 0;
      max = Math.max(max, amount);
      col.push({ date, amount, future: date > today });
    }
    cols.push(col);
  }
  return { cols, max };
}

export interface InsightCard {
  id: string;
  tone: "good" | "bad" | "neutral";
  title: string;
  body: string;
}

export function generateInsights(opts: {
  txns: Txn[];
  categories: Category[];
  key: MonthKey;
  resetDay: number;
  today: DateStr;
  format: (paise: number) => string;
}): InsightCard[] {
  const { txns, categories, key, resetDay, today, format } = opts;
  const p = getPeriod(key, resetDay);
  const prevKey = shiftMonthKey(key, -1);
  const prev = getPeriod(prevKey, resetDay);
  const isCurrent = today >= p.start && today < p.end;
  // Compare like-for-like: for the running month, compare against the same number of days last month.
  const elapsed = isCurrent ? diffDays(today, p.start) + 1 : p.days;
  const prevCut: Period = { ...prev, end: isCurrent ? addDays(prev.start, Math.min(elapsed, prev.days)) : prev.end };
  const cur = totalsFor(txns, p);
  const last = totalsFor(txns, prevCut);
  const catName = new Map(categories.map((c) => [c.id, c]));
  const cards: InsightCard[] = [];
  const pct = (n: number) => `${Math.round(Math.abs(n) * 100)}%`;
  // Early in a month, "vs this point last month" compares a day or two of data — too noisy to be useful.
  const comparable = !isCurrent || elapsed >= 7;
  const suffix = isCurrent ? " at this point last month" : " last month";

  // Category swings (expense only)
  const swings: { id: string; delta: number; ratio: number; now: number; before: number }[] = [];
  for (const c of categories) {
    if (c.type !== "EXPENSE") continue;
    const now = cur.byCategory.get(c.id) ?? 0;
    const before = last.byCategory.get(c.id) ?? 0;
    if (comparable && before >= 500_00 && now > 0) swings.push({ id: c.id, delta: now - before, ratio: (now - before) / before, now, before });
  }
  swings.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));
  for (const s of swings.slice(0, 3)) {
    const name = catName.get(s.id)?.name ?? "a category";
    if (Math.abs(s.ratio) < 0.1) continue;
    cards.push(
      s.ratio > 0
        ? {
            id: `swing-${s.id}`,
            tone: "bad",
            title: `${name} is up ${pct(s.ratio)}`,
            body: `You spent ${pct(s.ratio)} more on ${name} than${suffix} (${format(s.now)} vs ${format(s.before)}).`,
          }
        : {
            id: `swing-${s.id}`,
            tone: "good",
            title: `${name} is down ${pct(s.ratio)}`,
            body: `Nice — ${name} spending is ${pct(s.ratio)} lower than${suffix}. That's ${format(-s.delta)} saved.`,
          },
    );
  }

  // Overall spend
  if (comparable && last.expense > 0 && cur.expense > 0) {
    const r = (cur.expense - last.expense) / last.expense;
    if (Math.abs(r) >= 0.05)
      cards.push({
        id: "total",
        tone: r > 0 ? "bad" : "good",
        title: r > 0 ? `Spending up ${pct(r)}` : `Spending down ${pct(r)}`,
        body: `Total spending is ${format(cur.expense)} vs ${format(last.expense)}${suffix}.`,
      });
  }

  // Weekend vs weekday
  let weekend = 0;
  let weekday = 0;
  for (const t of txns) {
    if (t.type !== "EXPENSE" || !inPeriod(t.date, p)) continue;
    if (weekdayMon0(t.date) >= 5) weekend += t.amount;
    else weekday += t.amount;
  }
  if (weekend + weekday > 0 && weekend / (weekend + weekday) > 0.45)
    cards.push({
      id: "weekend",
      tone: "neutral",
      title: "Weekends are pricey",
      body: `${pct(weekend / (weekend + weekday))} of this month's spending happened on Saturdays and Sundays.`,
    });

  // Savings rate
  const rate = savingsRate(cur.income, cur.expense);
  if (rate !== null) {
    cards.push(
      rate >= 0.2
        ? {
            id: "savings",
            tone: "good",
            title: `Saving ${pct(rate)} of income`,
            body: "You're at or above the 20% savings mark from the 50/30/20 rule. Keep it up!",
          }
        : {
            id: "savings",
            tone: rate < 0 ? "bad" : "neutral",
            title: rate < 0 ? "Spending more than you earn" : `Saving ${pct(rate)} of income`,
            body:
              rate < 0
                ? "This month's expenses are higher than income so far. Review your top categories."
                : "Aim for 20% savings — trimming your top category by a little goes a long way.",
          },
    );
  }

  // Biggest single expense
  const biggest = txns
    .filter((t) => t.type === "EXPENSE" && inPeriod(t.date, p))
    .sort((a, b) => b.amount - a.amount)[0];
  if (biggest && cur.expense > 0 && biggest.amount / cur.expense > 0.25)
    cards.push({
      id: "biggest",
      tone: "neutral",
      title: "One big-ticket item",
      body: `${biggest.merchant || catName.get(biggest.categoryId)?.name || "One expense"} (${format(biggest.amount)}) is ${pct(biggest.amount / cur.expense)} of this month's spending.`,
    });

  return cards.slice(0, 6);
}

/** Investment totals by category for a period and all-time. */
export function investmentSummary(txns: Txn[], p: Period) {
  let month = 0;
  let all = 0;
  const byCatMonth = new Map<string, number>();
  const byCatAll = new Map<string, number>();
  for (const t of txns) {
    if (t.type !== "INVESTMENT") continue;
    all += t.amount;
    byCatAll.set(t.categoryId, (byCatAll.get(t.categoryId) ?? 0) + t.amount);
    if (inPeriod(t.date, p)) {
      month += t.amount;
      byCatMonth.set(t.categoryId, (byCatMonth.get(t.categoryId) ?? 0) + t.amount);
    }
  }
  return { month, all, byCatMonth, byCatAll };
}

export { periodKeyFor };
