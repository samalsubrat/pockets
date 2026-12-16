import { connection } from "next/server";
import { assertCron, errorResponse } from "@/server/api";
import { materializeRecurring } from "@/server/recurring";

/** Daily: generate due recurring entries for everyone (also runs lazily on each app load). */
export async function GET(req: Request) {
  await connection();
  try {
    assertCron(req);
    const created = await materializeRecurring();
    return Response.json({ created });
  } catch (e) {
    return errorResponse(e);
  }
}
