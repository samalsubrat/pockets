import { ruleSchema } from "@/lib/validators";
import { assertCategories, HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { ruleOut } from "@/server/serialize";

export const PATCH = route<{ id: string }>(async ({ req, userId, params }) => {
  const body = await parseBody(req, ruleSchema.partial());
  const rule = await prisma.merchantRule.findFirst({ where: { id: params.id, userId } });
  if (!rule) throw new HttpError(404, "Rule not found");
  if (body.categoryId) await assertCategories(userId, [body.categoryId]);
  if (body.pattern && body.pattern !== rule.pattern) {
    const clash = await prisma.merchantRule.findUnique({ where: { userId_pattern: { userId, pattern: body.pattern } } });
    if (clash) throw new HttpError(409, "A rule for that text already exists");
  }
  const updated = await prisma.merchantRule.update({ where: { id: rule.id }, data: body });
  return ruleOut(updated);
});

export const DELETE = route<{ id: string }>(async ({ userId, params }) => {
  await prisma.merchantRule.deleteMany({ where: { id: params.id, userId } });
  return { ok: true };
});
