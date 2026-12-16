import { ruleSchema } from "@/lib/validators";
import { assertCategories, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { ruleOut } from "@/server/serialize";

/** Create or replace the rule for a pattern ("merchant contains X → category Y"). */
export const POST = route(async ({ req, userId }) => {
  const body = await parseBody(req, ruleSchema);
  await assertCategories(userId, [body.categoryId]);
  const rule = await prisma.merchantRule.upsert({
    where: { userId_pattern: { userId, pattern: body.pattern } },
    create: { userId, ...body },
    update: { categoryId: body.categoryId },
  });
  return ruleOut(rule);
});
