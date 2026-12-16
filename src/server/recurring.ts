import "server-only";
import { dateToDb, dbToDate, todayInTz } from "@/lib/dates";
import { prisma } from "./db";
import { nextOccurrenceAfter } from "./recurring-math";

export { nextOccurrenceAfter, occurrence } from "./recurring-math";

const MAX_BACKFILL = 400;

/** Creates any due recurring entries up to `today` for one user (or all users when userId is omitted). */
export async function materializeRecurring(userId?: string) {
  const rules = await prisma.recurringRule.findMany({
    where: { active: true, ...(userId ? { userId } : {}) },
    include: { user: { select: { timezone: true } } },
  });
  let created = 0;
  for (const rule of rules) {
    const today = todayInTz(rule.user.timezone);
    let next = dbToDate(rule.nextDate);
    if (next > today) continue;
    const start = dbToDate(rule.startDate);
    const rows = [];
    let guard = 0;
    while (next <= today && guard++ < MAX_BACKFILL) {
      rows.push({
        id: `rec_${rule.id}_${next}`,
        userId: rule.userId,
        type: rule.type,
        amount: rule.amount,
        categoryId: rule.categoryId,
        merchant: rule.merchant,
        note: rule.note,
        date: dateToDb(next),
        paymentMode: rule.paymentMode,
        source: "RECURRING" as const,
        recurringId: rule.id,
      });
      next = nextOccurrenceAfter(start, rule.frequency, next);
    }
    await prisma.$transaction([
      prisma.transaction.createMany({ data: rows, skipDuplicates: true }),
      prisma.recurringRule.update({ where: { id: rule.id }, data: { nextDate: dateToDb(next) } }),
    ]);
    created += rows.length;
  }
  return created;
}
