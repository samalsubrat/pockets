import "server-only";
import { DEFAULT_CATEGORIES } from "@/lib/defaults";
import { prisma } from "./db";

/** Creates the default categories for a user (idempotent). */
export async function seedUserDefaults(userId: string) {
  await prisma.category.createMany({
    data: DEFAULT_CATEGORIES.map((c, i) => ({
      userId,
      name: c.name,
      type: c.type,
      icon: c.icon,
      color: c.color,
      isDefault: true,
      sortOrder: i,
    })),
    skipDuplicates: true,
  });
}
