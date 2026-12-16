import "server-only";
import { dateToDb, getPeriod, periodKeyFor } from "@/lib/dates";
import { formatMoney, setCurrency } from "@/lib/money";
import { prisma } from "./db";
import { sendOnce } from "./push";

/**
 * After expenses change, notify when a category crosses 80% / 100% of its budget.
 * `touched` is a list of (categoryId, date) pairs that were written.
 */
export async function checkBudgetAlerts(userId: string, touched: { categoryId: string; date: string }[]) {
  if (touched.length === 0) return;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { notifyBudgetAlerts: true, budgetResetDay: true, currency: true },
  });
  if (!user?.notifyBudgetAlerts) return;
  setCurrency(user.currency);

  const pairs = new Map<string, { categoryId: string; month: string }>();
  for (const t of touched) {
    const month = periodKeyFor(t.date, user.budgetResetDay);
    pairs.set(`${t.categoryId}|${month}`, { categoryId: t.categoryId, month });
  }

  for (const { categoryId, month } of pairs.values()) {
    const budget = await prisma.budget.findUnique({
      where: { userId_categoryId_month: { userId, categoryId, month } },
      include: { category: { select: { name: true } } },
    });
    if (!budget || budget.amount <= 0) continue;
    const p = getPeriod(month, user.budgetResetDay);
    const agg = await prisma.transaction.aggregate({
      _sum: { amount: true },
      where: { userId, categoryId, type: "EXPENSE", date: { gte: dateToDb(p.start), lt: dateToDb(p.end) } },
    });
    const spent = agg._sum.amount ?? 0;
    const ratio = spent / budget.amount;
    const name = budget.category.name;
    if (ratio >= 1) {
      await sendOnce(userId, `budget:${categoryId}:100`, month, {
        title: `${name} budget used up`,
        body: `You've spent ${formatMoney(spent)} of your ${formatMoney(budget.amount)} ${name} budget.`,
        url: "/budgets",
        tag: `budget-${categoryId}`,
      });
    } else if (ratio >= 0.8) {
      await sendOnce(userId, `budget:${categoryId}:80`, month, {
        title: `${Math.round(ratio * 100)}% of ${name} budget used`,
        body: `${formatMoney(budget.amount - spent)} left for ${name} this month.`,
        url: "/budgets",
        tag: `budget-${categoryId}`,
      });
    }
  }
}
