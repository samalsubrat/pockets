"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { addMonthsClamped, getPeriod, periodKeyFor, todayStr } from "@/lib/dates";
import { setCurrency } from "@/lib/money";
import type { Meta, OutboxOp, Settings, Txn, TxnInput } from "@/lib/types";
import { api, newId } from "./api";
import { applyOutbox, enqueue, onOutboxChange, readOutbox } from "./outbox";
import { flushOutbox, requestBackgroundSync } from "./sync";

/** Transactions loaded by default: ~14 months back, enough for 12-month insights and streaks. */
export function txnWindowStart(today = todayStr()) {
  return addMonthsClamped(`${today.slice(0, 7)}-01`, -14);
}

export type MetaData = Meta & { investBefore: Record<string, number> };

export function useMeta() {
  const from = txnWindowStart();
  const q = useQuery({
    queryKey: ["meta"],
    queryFn: () => api<MetaData>(`/api/bootstrap?before=${from}`),
    staleTime: 60_000,
  });
  // Module-level formatter state; idempotent, so setting it during render is safe.
  if (q.data?.settings.currency) setCurrency(q.data.settings.currency);
  return q;
}

async function fetchTxns(from: string, to: string | null) {
  const qs = new URLSearchParams({ from, ...(to ? { to } : {}) });
  const [res, ops] = await Promise.all([api<{ transactions: Txn[] }>(`/api/transactions?${qs}`), readOutbox()]);
  return applyOutbox(res.transactions, ops, { from, to });
}

/** The main transaction window (most screens). */
export function useTxns() {
  const from = txnWindowStart();
  return useQuery({
    queryKey: ["txns", from, null],
    queryFn: () => fetchTxns(from, null),
    staleTime: 30_000,
  });
}

/** Arbitrary range (used when filters reach beyond the main window). */
export function useTxnsRange(from: string | null, to: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["txns", from, to],
    queryFn: () => fetchTxns(from!, to),
    enabled: enabled && !!from,
    staleTime: 30_000,
  });
}

/** Convenience: settings + current period info. */
export function usePeriodInfo() {
  const meta = useMeta();
  const resetDay = meta.data?.settings.budgetResetDay ?? 1;
  const today = todayStr();
  const currentKey = periodKeyFor(today, resetDay);
  return { resetDay, today, currentKey, currentPeriod: getPeriod(currentKey, resetDay) };
}

// ───────────── Writes (through the offline outbox) ─────────────

function patchTxnCaches(qc: QueryClient, op: OutboxOp) {
  for (const [key, data] of qc.getQueriesData<Txn[]>({ queryKey: ["txns"] })) {
    if (!data) continue;
    const [, from, to] = key as [string, string, string | null];
    qc.setQueryData<Txn[]>(key, applyOutbox(data, [op], { from, to }));
  }
}

async function commit(qc: QueryClient, ops: OutboxOp[]) {
  for (const op of ops) {
    await enqueue(op);
    patchTxnCaches(qc, op);
  }
  void requestBackgroundSync();
  if (navigator.onLine) void flushOutbox(qc);
}

export function useTxnWriter() {
  const qc = useQueryClient();
  return useMemo(
    () => ({
      async save(txn: TxnInput, recurring?: OutboxOp & { kind: "recurring" }) {
        const ops: OutboxOp[] = [];
        if (recurring) ops.push(recurring);
        ops.push({ opId: newId(), kind: "upsert", txn, ts: Date.now() });
        await commit(qc, ops);
      },
      async saveMany(txns: TxnInput[]) {
        const ts = Date.now();
        await commit(
          qc,
          txns.map((txn, i) => ({ opId: newId(), kind: "upsert" as const, txn, ts: ts + i })),
        );
      },
      async remove(ids: string[]) {
        const ts = Date.now();
        await commit(
          qc,
          ids.map((id, i) => ({ opId: newId(), kind: "delete" as const, id, ts: ts + i })),
        );
      },
    }),
    [qc],
  );
}

export function toInput(t: Txn): TxnInput {
  return {
    id: t.id,
    type: t.type,
    amount: t.amount,
    categoryId: t.categoryId,
    merchant: t.merchant,
    note: t.note,
    date: t.date,
    paymentMode: t.paymentMode,
    source: t.source,
    recurringId: t.recurringId,
  };
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function useOnline() {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/** Pending outbox size + online state, for the sync indicator. */
export function useSyncState() {
  const qc = useQueryClient();
  const [pending, setPending] = useState(0);
  const online = useOnline();
  useEffect(() => {
    let alive = true;
    const refresh = () => readOutbox().then((o) => alive && setPending(o.length));
    void refresh();
    const off = onOutboxChange(refresh);
    const up = () => void flushOutbox(qc).then(refresh);
    window.addEventListener("online", up);
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "OUTBOX_SYNCED") {
        refresh();
        void qc.invalidateQueries({ queryKey: ["txns"] });
      }
    };
    navigator.serviceWorker?.addEventListener("message", onMsg);
    return () => {
      alive = false;
      off();
      window.removeEventListener("online", up);
      navigator.serviceWorker?.removeEventListener("message", onMsg);
    };
  }, [qc]);
  return { pending, online };
}

// ───────────── Online-only writes for settings & config ─────────────

function requireOnline() {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    throw new Error("You're offline — this change needs a connection.");
  }
}

export function useMetaMutation<TVars, TRes = unknown>(
  fn: (vars: TVars) => Promise<TRes>,
  opts: { success?: string | ((r: TRes, v: TVars) => string | undefined); invalidateTxns?: boolean } = {},
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: TVars) => {
      requireOnline();
      return fn(vars);
    },
    onSuccess: async (res, vars) => {
      await qc.invalidateQueries({ queryKey: ["meta"] });
      if (opts.invalidateTxns) await qc.invalidateQueries({ queryKey: ["txns"] });
      const msg = typeof opts.success === "function" ? opts.success(res, vars) : opts.success;
      if (msg) toast.success(msg);
    },
    onError: (e: Error) => toast.error(e.message),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Settings>) => {
      requireOnline();
      return api<Settings>("/api/settings", { method: "PATCH", json: patch });
    },
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ["meta"] });
      const prev = qc.getQueryData<MetaData>(["meta"]);
      if (prev) qc.setQueryData<MetaData>(["meta"], { ...prev, settings: { ...prev.settings, ...patch } });
      return { prev };
    },
    onError: (e: Error, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["meta"], ctx.prev);
      toast.error(e.message);
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["meta"] }),
  });
}
