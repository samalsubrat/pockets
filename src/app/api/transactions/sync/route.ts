import { after } from "next/server";
import { dateToDb } from "@/lib/dates";
import { syncSchema } from "@/lib/validators";
import { assertCategories, parseBody, route } from "@/server/api";
import { checkBudgetAlerts } from "@/server/alerts";
import { prisma } from "@/server/db";
import { nextOccurrenceAfter } from "@/server/recurring";

/**
 * Applies a batch of offline-outbox operations idempotently, in order.
 * Upserts use client-generated ids, so retries never duplicate entries.
 */
export const POST = route(async ({ req, userId }) => {
  const { ops } = await parseBody(req, syncSchema);

  await assertCategories(userId, [
    ...ops.flatMap((o) => (o.kind === "upsert" ? [o.txn.categoryId] : o.kind === "recurring" ? [o.rule.categoryId] : [])),
  ]);

  const applied: string[] = [];
  const failed: { opId: string; error: string }[] = [];
  const touched: { categoryId: string; date: string }[] = [];

  for (const op of ops) {
    try {
      if (op.kind === "recurring") {
        const r = op.rule;
        const existing = await prisma.recurringRule.findUnique({ where: { id: r.id } });
        if (existing && existing.userId !== userId) throw new Error("Forbidden");
        if (!existing) {
          await prisma.recurringRule.create({
            data: {
              id: r.id,
              userId,
              frequency: r.frequency,
              type: r.type,
              amount: r.amount,
              categoryId: r.categoryId,
              merchant: r.merchant,
              note: r.note,
              paymentMode: r.paymentMode,
              startDate: dateToDb(r.startDate),
              // the first occurrence is saved by the client as a normal entry
              nextDate: dateToDb(nextOccurrenceAfter(r.startDate, r.frequency, r.startDate)),
            },
          });
        }
      } else if (op.kind === "upsert") {
        const t = op.txn;
        const existing = await prisma.transaction.findUnique({ where: { id: t.id }, select: { userId: true } });
        if (existing && existing.userId !== userId) throw new Error("Forbidden");
        let recurringId = t.recurringId;
        if (recurringId) {
          const rule = await prisma.recurringRule.findFirst({ where: { id: recurringId, userId }, select: { id: true } });
          if (!rule) recurringId = null;
        }
        const data = {
          type: t.type,
          amount: t.amount,
          categoryId: t.categoryId,
          merchant: t.merchant || null,
          note: t.note || null,
          date: dateToDb(t.date),
          paymentMode: t.paymentMode,
          source: t.source,
          recurringId,
        };
        await prisma.transaction.upsert({
          where: { id: t.id },
          create: { id: t.id, userId, ...data },
          update: data,
        });
        if (t.type === "EXPENSE") touched.push({ categoryId: t.categoryId, date: t.date });
      } else {
        await prisma.transaction.deleteMany({ where: { id: op.id, userId } });
      }
      applied.push(op.opId);
    } catch (e) {
      failed.push({ opId: op.opId, error: e instanceof Error ? e.message : "failed" });
    }
  }

  if (touched.length) after(() => checkBudgetAlerts(userId, touched).catch((e) => console.error("alerts", e)));
  return { applied, failed };
});
