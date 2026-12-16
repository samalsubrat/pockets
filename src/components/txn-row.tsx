"use client";

import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { Check, CloudUpload, Pencil, Repeat, Trash } from "lucide-react";
import { CategoryAvatar } from "@/components/category-avatar";
import { PAYMENT_MODE_LABEL } from "@/lib/defaults";
import { formatMoney } from "@/lib/money";
import type { Category, Txn } from "@/lib/types";
import { cn } from "@/lib/utils";

const THRESHOLD = 88;

export function TxnRow({
  txn,
  category,
  onEdit,
  onDelete,
  selectMode = false,
  selected = false,
  onToggleSelect,
  swipe = true,
}: {
  txn: Txn;
  category: Category | undefined;
  onEdit: (t: Txn) => void;
  onDelete?: (t: Txn) => void;
  selectMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (t: Txn) => void;
  swipe?: boolean;
}) {
  const x = useMotionValue(0);
  const editOpacity = useTransform(x, [0, THRESHOLD], [0, 1]);
  const deleteOpacity = useTransform(x, [-THRESHOLD, 0], [1, 0]);
  const canSwipe = swipe && !selectMode && !!onDelete;

  const sign = txn.type === "INCOME" ? "+" : txn.type === "EXPENSE" ? "−" : "";
  const title = txn.merchant || category?.name || "Entry";
  const sub = [txn.merchant ? category?.name : null, PAYMENT_MODE_LABEL[txn.paymentMode], txn.note]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="relative overflow-hidden rounded-2xl">
      {canSwipe && (
        <>
          <motion.div
            style={{ opacity: editOpacity }}
            className="absolute inset-0 flex items-center rounded-2xl bg-primary pl-5 text-primary-foreground"
            aria-hidden
          >
            <Pencil className="size-5" /> <span className="ml-2 text-sm font-medium">Edit</span>
          </motion.div>
          <motion.div
            style={{ opacity: deleteOpacity }}
            className="absolute inset-0 flex items-center justify-end rounded-2xl bg-coral pr-5 text-white"
            aria-hidden
          >
            <span className="mr-2 text-sm font-medium">Delete</span> <Trash className="size-5" />
          </motion.div>
        </>
      )}
      <motion.div
        drag={canSwipe ? "x" : false}
        dragDirectionLock
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.55}
        style={{ x, touchAction: "pan-y" }}
        onDragEnd={(_, info) => {
          if (info.offset.x < -THRESHOLD && onDelete) {
            void animate(x, -500, { duration: 0.18 }).then(() => {
              onDelete(txn);
              x.set(0);
            });
          } else if (info.offset.x > THRESHOLD) {
            void animate(x, 0, { duration: 0.2 });
            onEdit(txn);
          }
        }}
        className="relative bg-background"
      >
        <button
          type="button"
          onClick={() => (selectMode ? onToggleSelect?.(txn) : onEdit(txn))}
          className={cn(
            "flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition-colors hover:bg-muted/50",
            selected && "bg-accent hover:bg-accent",
          )}
          aria-pressed={selectMode ? selected : undefined}
        >
          {selectMode && (
            <span
              className={cn(
                "grid size-5 shrink-0 place-items-center rounded-md border-2 transition",
                selected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/40",
              )}
            >
              {selected && <Check className="size-3.5" strokeWidth={3} />}
            </span>
          )}
          <CategoryAvatar category={category} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="truncate text-[15px] font-medium">{title}</span>
              {txn.recurringId && <Repeat className="size-3 shrink-0 text-muted-foreground" aria-label="Repeating" />}
              {txn.pending && <CloudUpload className="size-3 shrink-0 text-amber" aria-label="Waiting to sync" />}
            </span>
            <span className="block truncate text-xs text-muted-foreground">{sub}</span>
          </span>
          <span
            className={cn(
              "shrink-0 text-[15px] font-semibold tabular-nums",
              txn.type === "INCOME" && "text-success",
              txn.type === "INVESTMENT" && "text-series-invest",
            )}
          >
            {sign}
            {formatMoney(txn.amount)}
          </span>
        </button>
      </motion.div>
    </div>
  );
}
