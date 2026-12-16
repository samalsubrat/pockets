"use client";

// Offline outbox: every transaction write lands here first (IndexedDB), then syncs.
// The service worker reads the same store for Background Sync — keep names in sync with public/sw.js.

import { createStore, del, delMany, entries, set, clear } from "idb-keyval";
import type { OutboxOp, Txn } from "@/lib/types";

export const OUTBOX_DB = "pocket-outbox";
export const OUTBOX_STORE = "ops";

let store: ReturnType<typeof createStore> | null = null;
const getStore = () => (store ??= createStore(OUTBOX_DB, OUTBOX_STORE));

type Listener = () => void;
const listeners = new Set<Listener>();
export function onOutboxChange(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((l) => l());

export async function enqueue(op: OutboxOp) {
  await set(op.opId, op, getStore());
  emit();
}

export async function readOutbox(): Promise<OutboxOp[]> {
  if (typeof indexedDB === "undefined") return [];
  const all = await entries<string, OutboxOp>(getStore());
  return all.map(([, v]) => v).sort((a, b) => a.ts - b.ts);
}

export async function removeOps(ids: string[]) {
  if (ids.length === 1) await del(ids[0], getStore());
  else if (ids.length) await delMany(ids, getStore());
  emit();
}

export async function clearOutbox() {
  await clear(getStore());
  emit();
}

/** Overlay pending writes on server data so offline edits show everywhere. */
export function applyOutbox(rows: Txn[], ops: OutboxOp[], range?: { from: string; to?: string | null }): Txn[] {
  if (ops.length === 0) return rows;
  const map = new Map(rows.map((r) => [r.id, r]));
  for (const op of ops) {
    if (op.kind === "upsert") {
      const t = op.txn;
      const prev = map.get(t.id);
      const inRange = !range || (t.date >= range.from && (!range.to || t.date < range.to));
      if (!inRange) {
        map.delete(t.id);
        continue;
      }
      const now = new Date(op.ts).toISOString();
      map.set(t.id, { ...t, createdAt: prev?.createdAt ?? now, updatedAt: now, pending: true });
    } else if (op.kind === "delete") {
      map.delete(op.id);
    }
  }
  return sortTxns([...map.values()]);
}

export function sortTxns(rows: Txn[]) {
  return rows.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
}
