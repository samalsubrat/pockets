import { budgetsCopySchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";

/** Copy every budget from one month to another (overwrites the target month's amounts). */
export const POST = route(async ({ req, userId }) => {
  const { from, to } = await parseBody(req, budgetsCopySchema);
  if (from === to) throw new HttpError(400, "Pick a different month");
  const source = await prisma.budget.findMany({ where: { userId, month: from } });
  if (source.length === 0) throw new HttpError(404, "No budgets to copy from that month");
  await prisma.$transaction(
    source.map((b) =>
      prisma.budget.upsert({
        where: { userId_categoryId_month: { userId, categoryId: b.categoryId, month: to } },
        create: { userId, categoryId: b.categoryId, month: to, amount: b.amount },
        update: { amount: b.amount },
      }),
    ),
  );
  return { copied: source.length };
});
