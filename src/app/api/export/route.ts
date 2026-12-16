import Papa from "papaparse";
import { dbToDate } from "@/lib/dates";
import { paiseToRupeeString } from "@/lib/money";
import { route } from "@/server/api";
import { prisma } from "@/server/db";

/** CSV export of every transaction the user has ever recorded. */
export const GET = route(async ({ userId }) => {
  const rows = await prisma.transaction.findMany({
    where: { userId },
    include: { category: { select: { name: true } } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
  });
  const csv = Papa.unparse({
    fields: ["Date", "Type", "Amount", "Category", "Merchant", "Payment mode", "Note", "Source", "Created at"],
    data: rows.map((t) => [
      dbToDate(t.date),
      t.type,
      paiseToRupeeString(t.amount),
      t.category.name,
      t.merchant ?? "",
      t.paymentMode,
      t.note ?? "",
      t.source,
      t.createdAt.toISOString(),
    ]),
  });
  const stamp = new Date().toISOString().slice(0, 10);
  // BOM so Excel opens ₹ / UTF-8 text correctly
  return new Response("﻿" + csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="pocket-export-${stamp}.csv"`,
    },
  });
});
