"use client";

import type { QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { OutboxOp } from "@/lib/types";
import { ApiError, api } from "./api";
import { readOutbox, removeOps } from "./outbox";

const BATCH = 100;
let running: Promise<SyncResult> | null = null;

export interface SyncResult {
  synced: number;
  remaining: number;
  offline: boolean;
}

type Resp = { applied: string[]; failed: { opId: string; error: string }[] };

async function send(ops: OutboxOp[]): Promise<Resp> {
  return api<Resp>("/api/transactions/sync", { method: "POST", json: { ops } });
}

/** Push every queued write to the server. Safe to call often; concurrent calls share one run. */
export function flushOutbox(qc?: QueryClient): Promise<SyncResult> {
  if (running) return running;
  running = (async () => {
    let synced = 0;
    let offline = false;
    try {
      const ops = await readOutbox();
      for (let i = 0; i < ops.length; i += BATCH) {
        const batch = ops.slice(i, i + BATCH);
        try {
          const r = await send(batch);
          await removeOps([...r.applied, ...r.failed.map((f) => f.opId)]);
          synced += r.applied.length;
          if (r.failed.length) toast.error(`${r.failed.length} change${r.failed.length > 1 ? "s" : ""} couldn't be saved`);
        } catch (e) {
          if (e instanceof ApiError && e.status === 400) {
            // Isolate the bad op(s) so one malformed entry can't block the queue forever.
            for (const op of batch) {
              try {
                const r = await send([op]);
                await removeOps([...r.applied, ...r.failed.map((f) => f.opId)]);
                synced += r.applied.length;
              } catch (inner) {
                if (inner instanceof ApiError && inner.status === 400) {
                  await removeOps([op.opId]);
                  toast.error("One offline entry was invalid and was discarded");
                } else throw inner;
              }
            }
          } else throw e;
        }
      }
    } catch (e) {
      offline = e instanceof ApiError && e.status === 0;
      if (!offline && !(e instanceof ApiError && e.status === 401)) console.warn("sync failed", e);
    }
    const remaining = (await readOutbox()).length;
    if (synced > 0 && qc) {
      await qc.invalidateQueries({ queryKey: ["txns"] });
      await qc.invalidateQueries({ queryKey: ["meta"] });
    }
    return { synced, remaining, offline };
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Ask the service worker to retry in the background when connectivity returns (Chromium). */
export async function requestBackgroundSync() {
  try {
    const reg = await navigator.serviceWorker?.ready;
    const syncMgr = (reg as ServiceWorkerRegistration & { sync?: { register(tag: string): Promise<void> } })?.sync;
    await syncMgr?.register("pocket-outbox");
  } catch {
    /* not supported — the in-page online listener covers it */
  }
}
