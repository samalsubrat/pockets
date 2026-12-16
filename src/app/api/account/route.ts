import { z } from "zod";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";

/** Permanently deletes the user and all of their data (cascades through every table). */
export const DELETE = route(async ({ req, userId }) => {
  const { confirm } = await parseBody(req, z.object({ confirm: z.string() }));
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { email: true } });
  if (!user) throw new HttpError(404, "Not found");
  if (confirm.trim().toLowerCase() !== "delete") throw new HttpError(400, 'Type "DELETE" to confirm');
  await prisma.$transaction([
    prisma.transaction.deleteMany({ where: { userId } }),
    prisma.verificationToken.deleteMany({ where: { identifier: user.email } }),
    prisma.user.delete({ where: { id: userId } }),
  ]);
  return { ok: true };
});
