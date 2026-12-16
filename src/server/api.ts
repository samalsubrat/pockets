import "server-only";
import { connection, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { auth } from "./auth";
import { prisma } from "./db";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export async function requireUserId(): Promise<string> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) throw new HttpError(401, "Not signed in");
  return id;
}

type Ctx<P> = { params: Promise<P> };

/**
 * Wraps a route handler: resolves the signed-in user, maps errors to JSON responses,
 * and marks responses as private/uncacheable by shared caches.
 */
export function route<P = Record<string, string>>(
  handler: (args: { req: NextRequest; userId: string; params: P }) => Promise<Response | unknown>,
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    // Per-user data: never prerender. Must stay outside the try so Next's prerender
    // bail-out isn't swallowed by our error mapping.
    await connection();
    try {
      const userId = await requireUserId();
      const params = (await ctx?.params) ?? ({} as P);
      const out = await handler({ req, userId, params });
      const res = out instanceof Response ? out : Response.json(out ?? { ok: true });
      res.headers.set("Cache-Control", "private, no-store");
      return res;
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof ZodError)
    return Response.json({ error: "Invalid request", issues: e.issues.slice(0, 5) }, { status: 400 });
  console.error(e);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}

export async function parseBody<T>(req: Request, schema: ZodType<T>): Promise<T> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new HttpError(400, "Invalid JSON");
  }
  return schema.parse(json);
}

/** Ensures every category id belongs to the user. */
export async function assertCategories(userId: string, ids: string[]) {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const count = await prisma.category.count({ where: { userId, id: { in: unique } } });
  if (count !== unique.length) throw new HttpError(400, "Unknown category");
}

/** Shared-secret check for cron endpoints. */
export function assertCron(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Unauthorized");
}
