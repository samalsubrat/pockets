import { after } from "next/server";
import { dateToDb } from "@/lib/dates";
import type { Meta } from "@/lib/types";
import { dateStr } from "@/lib/validators";
import { route } from "@/server/api";
import { evaluateBadges } from "@/server/badges";
import { prisma } from "@/server/db";
import { materializeRecurring } from "@/server/recurring";
import { seedUserDefaults } from "@/server/seed-user";
import { budgetOut, categoryOut, recurringOut, ruleOut, settingsOut } from "@/server/serialize";

/**
 * Everything except transactions: settings, categories, budgets, rules, recurring, badges.
 * `?before=YYYY-MM-DD` additionally returns all-time investment totals before that date
 * (the client adds what it has loaded itself).
 */
export const GET = route(async ({ req, userId }) => {
  const beforeParam = req.nextUrl.searchParams.get("before");
  const before = beforeParam && dateStr.safeParse(beforeParam).success ? beforeParam : null;

  await materializeRecurring(userId);

  const [user, initialCategories] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    prisma.category.findMany({ where: { userId }, orderBy: [{ type: "asc" }, { sortOrder: "asc" }] }),
  ]);
  let categories = initialCategories;
  if (categories.length === 0) {
    await seedUserDefaults(userId);
    categories = await prisma.category.findMany({ where: { userId }, orderBy: [{ type: "asc" }, { sortOrder: "asc" }] });
  }

  const [budgets, rules, recurring, badges, pushCount, investBefore] = await Promise.all([
    prisma.budget.findMany({ where: { userId }, orderBy: { month: "desc" }, take: 2000 }),
    prisma.merchantRule.findMany({ where: { userId }, orderBy: { pattern: "asc" } }),
    prisma.recurringRule.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
    evaluateBadges(userId),
    prisma.pushSubscription.count({ where: { userId } }),
    before
      ? prisma.transaction.groupBy({
          by: ["categoryId"],
          where: { userId, type: "INVESTMENT", date: { lt: dateToDb(before) } },
          _sum: { amount: true },
        })
      : Promise.resolve([]),
  ]);

  const meta: Meta & { investBefore: Record<string, number> } = {
    settings: settingsOut(user),
    categories: categories.map(categoryOut),
    budgets: budgets.map(budgetOut),
    rules: rules.map(ruleOut),
    recurring: recurring.map(recurringOut),
    badges: badges.map((b) => ({ code: b.code, earnedAt: b.earnedAt.toISOString() })),
    pushSubscribed: pushCount > 0,
    investBefore: Object.fromEntries(investBefore.map((g) => [g.categoryId, g._sum.amount ?? 0])),
  };

  // Tidy up expired rate-limit rows occasionally.
  after(() => prisma.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } }).catch(() => {}));
  return meta;
});
