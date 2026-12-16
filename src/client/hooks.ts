"use client";

import { useCallback, useMemo } from "react";
import { toast } from "sonner";
import { formatMoney } from "@/lib/money";
import type { Category, Txn } from "@/lib/types";
import { toInput, useMeta, useTxnWriter } from "./queries";

export function useCategoryMap() {
  const meta = useMeta();
  return useMemo(() => new Map<string, Category>((meta.data?.categories ?? []).map((c) => [c.id, c])), [meta.data]);
}

/** Delete one or many entries with an Undo toast that restores them. */
export function useDeleteWithUndo() {
  const writer = useTxnWriter();
  return useCallback(
    async (items: Txn[]) => {
      if (items.length === 0) return;
      await writer.remove(items.map((t) => t.id));
      const label =
        items.length === 1
          ? `Deleted ${formatMoney(items[0].amount)}${items[0].merchant ? ` · ${items[0].merchant}` : ""}`
          : `Deleted ${items.length} entries`;
      toast(label, {
        action: { label: "Undo", onClick: () => writer.saveMany(items.map(toInput)) },
        duration: 6000,
      });
    },
    [writer],
  );
}
