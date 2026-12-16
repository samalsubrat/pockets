import { connection } from "next/server";
import { dateToDb, hourInTz, todayInTz } from "@/lib/dates";
import { assertCron, errorResponse } from "@/server/api";
import { prisma } from "@/server/db";
import { pushConfigured, sendOnce } from "@/server/push";

/**
 * Hourly: a gentle reminder to users whose local reminder hour is now and who haven't
 * logged anything today. Only users with at least one push subscription are considered.
 */
export async function GET(req: Request) {
  await connection();
  try {
    assertCron(req);
    if (!pushConfigured()) return Response.json({ sent: 0, reason: "push not configured" });
    const users = await prisma.user.findMany({
      where: { notifyDailyReminder: true, pushSubscriptions: { some: {} } },
      select: { id: true, timezone: true, reminderHour: true },
    });
    let sent = 0;
    for (const u of users) {
      if (hourInTz(u.timezone) !== u.reminderHour) continue;
      const today = todayInTz(u.timezone);
      const loggedToday = await prisma.transaction.count({
        where: { userId: u.id, OR: [{ date: dateToDb(today) }, { createdAt: { gte: new Date(Date.now() - 12 * 3600_000) } }] },
      });
      if (loggedToday > 0) continue;
      sent += await sendOnce(u.id, "reminder", today, {
        title: "Anything to log today?",
        body: "Takes 5 seconds — tap to add today's spends.",
        url: "/?add=expense",
        tag: "daily-reminder",
      });
    }
    return Response.json({ sent });
  } catch (e) {
    return errorResponse(e);
  }
}
