import { categorySchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { categoryOut } from "@/server/serialize";

export const POST = route(async ({ req, userId }) => {
  const body = await parseBody(req, categorySchema);
  const clash = await prisma.category.findFirst({
    where: { userId, type: body.type, name: { equals: body.name, mode: "insensitive" } },
  });
  if (clash && !clash.archived) throw new HttpError(409, "A category with that name already exists");
  if (clash) {
    const revived = await prisma.category.update({ where: { id: clash.id }, data: { ...body, archived: false } });
    return categoryOut(revived);
  }
  const max = await prisma.category.aggregate({ where: { userId }, _max: { sortOrder: true } });
  const created = await prisma.category.create({
    data: { ...body, userId, sortOrder: (max._max.sortOrder ?? 0) + 1 },
  });
  return categoryOut(created);
});
