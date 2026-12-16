import "server-only";
import { BADGES } from "@/lib/badges";
import { dateToDb, dbToDate, getPeriod, periodKeyFor, shiftMonthKey, todayInTz } from "@/lib/dates";
import { loggingStreak, savingsRate, totalsFor, underBudgetStreak } from "@/lib/stats";
import type { Txn } from "@/lib/types";
import { budgetOut } from "./serialize";
import { prisma } from "./db";

/** Awards any newly-earned badges and returns the full earned list. */
export async function evaluateBadges(userId: string) {
  const earned = await prisma.userBadge.findMany({ where: { userId } });
  const have = new Set(earned.map((b) => b.code));
  const missing = BADGES.filter((b) => !have.has(b.code));
  if (missing.length === 0) return earned;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { timezone: true, budgetResetDay: true, monthlyIncome: true },
  });
  if (!user) return earned;
  const today = todayInTz(user.timezone);
  const currentKey = periodKeyFor(today, user.budgetResetDay);
  const from = getPeriod(shiftMonthKey(currentKey, -13), user.budgetResetDay).start;

  const rows = await prisma.transaction.findMany({
    where: { userId, date: { gte: dateToDb(from) } },
    select: { type: true, amount: true, date: true, createdAt: true, categoryId: true },
  });
  if (rows.length === 0) return earned;
  const txns = rows.map(
    (r) =>
      ({
        id: "",
        type: r.type,
        amount: r.amount,
        categoryId: r.categoryId,
        merchant: null,
        note: null,
        date: dbToDate(r.date),
        paymentMode: "UPI",
        source: "MANUAL",
        recurringId: null,
        createdAt: r.createdAt.toISOString(),
        updatedAt: "",
      }) satisfies Txn,
  );
  const budgets = (await prisma.budget.findMany({ where: { userId } })).map(budgetOut);

  const newly: string[] = [];
  const want = (code: string) => !have.has(code);
  if (want("first-entry")) newly.push("first-entry");
  if (want("first-investment") && txns.some((t) => t.type === "INVESTMENT")) newly.push("first-investment");
  const streak = loggingStreak(txns, today);
  if (want("streak-7") && streak >= 7) newly.push("streak-7");
  if (want("streak-30") && streak >= 30) newly.push("streak-30");
  if (want("under-budget-1") || want("under-budget-3")) {
    const ub = underBudgetStreak({
      txns,
      budgets,
      monthlyIncome: user.monthlyIncome,
      currentKey,
      resetDay: user.budgetResetDay,
      maxMonths: 12,
    });
    if (want("under-budget-1") && ub >= 1) newly.push("under-budget-1");
    if (want("under-budget-3") && ub >= 3) newly.push("under-budget-3");
  }
  if (want("saver-20")) {
    for (let i = 1; i <= 12; i++) {
      const t = totalsFor(txns, getPeriod(shiftMonthKey(currentKey, -i), user.budgetResetDay));
      const r = savingsRate(t.income, t.expense); // investments count as savings
      if (r !== null && r >= 0.2) {
        newly.push("saver-20");
        break;
      }
    }
  }
  if (newly.length === 0) return earned;
  await prisma.userBadge.createMany({ data: newly.map((code) => ({ userId, code })), skipDuplicates: true });
  return prisma.userBadge.findMany({ where: { userId } });
}
