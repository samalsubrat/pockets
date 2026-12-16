import { FALLBACK_CATEGORY } from "@/lib/defaults";
import { categoryPatchSchema } from "@/lib/validators";
import { HttpError, parseBody, route } from "@/server/api";
import { prisma } from "@/server/db";
import { categoryOut } from "@/server/serialize";

async function own(userId: string, id: string) {
  const c = await prisma.category.findFirst({ where: { id, userId } });
  if (!c) throw new HttpError(404, "Category not found");
  return c;
}

export const PATCH = route<{ id: string }>(async ({ req, userId, params }) => {
  const cat = await own(userId, params.id);
  const body = await parseBody(req, categoryPatchSchema);
  if (body.type && body.type !== cat.type) throw new HttpError(400, "Category type can't be changed");
  if (body.name && body.name.toLowerCase() !== cat.name.toLowerCase()) {
    const clash = await prisma.category.findFirst({
      where: { userId, type: cat.type, name: { equals: body.name, mode: "insensitive" }, NOT: { id: cat.id } },
    });
    if (clash) throw new HttpError(409, "A category with that name already exists");
  }
  const updated = await prisma.category.update({ where: { id: cat.id }, data: body });
  return categoryOut(updated);
});

/**
 * Deletes a category. Its entries move to `?moveTo=<id>` or the fallback category
 * of the same type ("Misc" for expenses). The fallback itself can't be deleted.
 */
export const DELETE = route<{ id: string }>(async ({ req, userId, params }) => {
  const cat = await own(userId, params.id);
  const fallbackName = FALLBACK_CATEGORY[cat.type];
  if (cat.isDefault && cat.name === fallbackName) throw new HttpError(400, `${fallbackName} can't be deleted`);
  const moveToId = req.nextUrl.searchParams.get("moveTo");
  let target = moveToId ? await prisma.category.findFirst({ where: { id: moveToId, userId, type: cat.type } }) : null;
  if (!target) {
    target =
      (await prisma.category.findFirst({ where: { userId, type: cat.type, name: fallbackName } })) ??
      (await prisma.category.create({
        data: { userId, type: cat.type, name: fallbackName, icon: "sparkles", color: "#64748b", isDefault: true },
      }));
  }
  if (target.id === cat.id) throw new HttpError(400, "Pick a different category to move entries to");
  await prisma.$transaction([
    prisma.transaction.updateMany({ where: { userId, categoryId: cat.id }, data: { categoryId: target.id } }),
    prisma.category.delete({ where: { id: cat.id } }),
  ]);
  return { ok: true, movedTo: target.id };
});
