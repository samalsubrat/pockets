import { dateToDb } from "@/lib/dates";
import { dateStr } from "@/lib/validators";
import { HttpError, route } from "@/server/api";
import { prisma } from "@/server/db";
import { txnOut } from "@/server/serialize";

/** GET /api/transactions?from=YYYY-MM-DD[&to=YYYY-MM-DD]  (to is exclusive) */
export const GET = route(async ({ req, userId }) => {
  const sp = req.nextUrl.searchParams;
  const from = dateStr.safeParse(sp.get("from"));
  const to = sp.get("to") ? dateStr.safeParse(sp.get("to")) : null;
  if (!from.success || (to && !to.success)) throw new HttpError(400, "from/to must be YYYY-MM-DD");
  const rows = await prisma.transaction.findMany({
    where: {
      userId,
      date: { gte: dateToDb(from.data), ...(to?.success ? { lt: dateToDb(to.data) } : {}) },
    },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    take: 20_000,
  });
  return { transactions: rows.map(txnOut) };
});
