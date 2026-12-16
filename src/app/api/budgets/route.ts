import { budgetsPutSchema } from "@/lib/validators";
import { assertCategories, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { budgetOut } from "@/server/serialize";

/** Replace the budget amounts for the given categories in a month. Amount 0 removes the budget. */
export const PUT = route(async ({ req, userId }) => {
  const { month, items } = await parseBody(req, budgetsPutSchema);
  await assertCategories(userId, items.map((i) => i.categoryId));
  await prisma.$transaction(
    items.map((i) =>
      i.amount > 0
        ? prisma.budget.upsert({
            where: { userId_categoryId_month: { userId, categoryId: i.categoryId, month } },
            create: { userId, categoryId: i.categoryId, month, amount: i.amount },
            update: { amount: i.amount },
          })
        : prisma.budget.deleteMany({ where: { userId, categoryId: i.categoryId, month } }),
    ),
  );
  const rows = await prisma.budget.findMany({ where: { userId, month } });
  return { budgets: rows.map(budgetOut) };
});
