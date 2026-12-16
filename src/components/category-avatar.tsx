import { CategoryIcon } from "@/lib/icons";
import type { Category } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CategoryAvatar({
  category,
  size = "md",
  className,
}: {
  category: Pick<Category, "icon" | "color"> | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const color = category?.color ?? "#64748b";
  const dims = size === "sm" ? "size-8 rounded-xl" : size === "lg" ? "size-12 rounded-2xl" : "size-10 rounded-xl";
  const icon = size === "sm" ? "size-4" : size === "lg" ? "size-6" : "size-5";
  return (
    <span
      className={cn("grid shrink-0 place-items-center", dims, className)}
      style={{ backgroundColor: `color-mix(in oklab, ${color} 16%, transparent)`, color }}
    >
      <CategoryIcon icon={category?.icon ?? "sparkles"} className={icon} />
    </span>
  );
}
