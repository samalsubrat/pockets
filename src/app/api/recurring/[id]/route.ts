import { addDays, dateToDb, dbToDate, todayInTz } from "@/lib/dates";
import { recurringPatchSchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { nextOccurrenceAfter } from "@/server/recurring";
import { recurringOut } from "@/server/serialize";

/** Pause / resume. Resuming skips the paused stretch instead of back-filling it. */
export const PATCH = route<{ id: string }>(async ({ req, userId, params }) => {
  const { active } = await parseBody(req, recurringPatchSchema);
  const rule = await prisma.recurringRule.findFirst({ where: { id: params.id, userId }, include: { user: true } });
  if (!rule) throw new HttpError(404, "Not found");
  let nextDate = rule.nextDate;
  if (active && !rule.active) {
    const today = todayInTz(rule.user.timezone);
    if (dbToDate(rule.nextDate) <= today) {
      // first occurrence on/after today
      const start = dbToDate(rule.startDate);
      nextDate = dateToDb(nextOccurrenceAfter(start, rule.frequency, addDays(today, -1)));
    }
  }
  const updated = await prisma.recurringRule.update({ where: { id: rule.id }, data: { active, nextDate } });
  return recurringOut(updated);
});

/** Stops the schedule. Entries already created are kept. */
export const DELETE = route<{ id: string }>(async ({ userId, params }) => {
  await prisma.recurringRule.deleteMany({ where: { id: params.id, userId } });
  return { ok: true };
});
