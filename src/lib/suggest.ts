// Smart category suggestions + recent merchants, learned from the user's own history.

import { BUILTIN_MERCHANTS } from "./defaults";
import type { Category, MerchantRule, PaymentMode, Txn, TxnType } from "./types";

export function normalizeMerchant(s: string | null | undefined) {
  return (s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9@.&' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Nicely cased merchant for display/storage ("swiggy  " -> "Swiggy"). */
export function tidyMerchant(s: string) {
  const t = s.replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (t !== t.toLowerCase() && t !== t.toUpperCase()) return t; // user already cased it
  return t
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase())
    .slice(0, 80);
}

export interface Suggester {
  suggest(merchant: string, type: TxnType): { categoryId: string; reason: "rule" | "history" | "builtin" } | null;
}

export function buildSuggester(txns: Txn[], categories: Category[], rules: MerchantRule[]): Suggester {
  const active = categories.filter((c) => !c.archived);
  const byId = new Map(active.map((c) => [c.id, c]));
  const byName = new Map(active.map((c) => [`${c.type}:${c.name.toLowerCase()}`, c]));

  // merchant -> categoryId -> count (most recent entries weigh a bit more)
  const history = new Map<string, Map<string, number>>();
  const sorted = [...txns].sort((a, b) => (a.date < b.date ? -1 : 1));
  sorted.forEach((t, i) => {
    const m = normalizeMerchant(t.merchant);
    if (!m) return;
    const inner = history.get(m) ?? new Map<string, number>();
    inner.set(t.categoryId, (inner.get(t.categoryId) ?? 0) + 1 + i / sorted.length);
    history.set(m, inner);
  });

  const sortedRules = [...rules].sort((a, b) => b.pattern.length - a.pattern.length);

  return {
    suggest(merchant, type) {
      const m = normalizeMerchant(merchant);
      if (m.length < 2) return null;
      for (const r of sortedRules) {
        const c = byId.get(r.categoryId);
        if (c && c.type === type && m.includes(r.pattern.toLowerCase())) return { categoryId: c.id, reason: "rule" };
      }
      const exact = history.get(m);
      const pick = (inner: Map<string, number>) => {
        let best: string | null = null;
        let score = -1;
        for (const [cid, s] of inner) {
          if (byId.get(cid)?.type === type && s > score) {
            best = cid;
            score = s;
          }
        }
        return best;
      };
      if (exact) {
        const c = pick(exact);
        if (c) return { categoryId: c, reason: "history" };
      }
      // prefix match on history ("swig" -> "swiggy")
      if (m.length >= 3) {
        for (const [hm, inner] of history) {
          if (hm.startsWith(m) || m.startsWith(hm)) {
            const c = pick(inner);
            if (c) return { categoryId: c, reason: "history" };
          }
        }
      }
      const padded = ` ${m} `;
      for (const [key, catName] of Object.entries(BUILTIN_MERCHANTS)) {
        if (padded.includes(key)) {
          const c = byName.get(`${type}:${catName.toLowerCase()}`);
          if (c) return { categoryId: c.id, reason: "builtin" };
        }
      }
      return null;
    },
  };
}

export interface RecentMerchant {
  merchant: string;
  categoryId: string;
  typicalAmount: number;
  paymentMode: PaymentMode;
  count: number;
  lastDate: string;
}

/** Most recently used merchants for a type, with their typical (median) amount. */
export function recentMerchants(txns: Txn[], type: TxnType, limit = 8): RecentMerchant[] {
  const groups = new Map<string, Txn[]>();
  for (const t of txns) {
    if (t.type !== type || !t.merchant) continue;
    const k = normalizeMerchant(t.merchant);
    if (!k) continue;
    const g = groups.get(k) ?? [];
    g.push(t);
    groups.set(k, g);
  }
  const out: RecentMerchant[] = [];
  for (const g of groups.values()) {
    g.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1));
    const amounts = g.map((t) => t.amount).sort((a, b) => a - b);
    const median = amounts[Math.floor(amounts.length / 2)];
    const catCount = new Map<string, number>();
    for (const t of g) catCount.set(t.categoryId, (catCount.get(t.categoryId) ?? 0) + 1);
    const categoryId = [...catCount.entries()].sort((a, b) => b[1] - a[1])[0][0];
    out.push({
      merchant: g[0].merchant!,
      categoryId,
      typicalAmount: median,
      paymentMode: g[0].paymentMode,
      count: g.length,
      lastDate: g[0].date,
    });
  }
  // recency first, frequency as tiebreaker
  return out.sort((a, b) => (a.lastDate === b.lastDate ? b.count - a.count : a.lastDate < b.lastDate ? 1 : -1)).slice(0, limit);
}

/** Category usage counts for ordering chips (top 4 first). */
export function categoryUsage(txns: Txn[], type: TxnType) {
  const m = new Map<string, number>();
  for (const t of txns) if (t.type === type) m.set(t.categoryId, (m.get(t.categoryId) ?? 0) + 1);
  return m;
}

export function orderCategoriesByUsage(categories: Category[], txns: Txn[], type: TxnType) {
  const usage = categoryUsage(txns, type);
  const list = categories.filter((c) => c.type === type && !c.archived);
  const byOrder = [...list].sort((a, b) => a.sortOrder - b.sortOrder);
  const top = [...list]
    .filter((c) => (usage.get(c.id) ?? 0) > 0)
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0))
    .slice(0, 4);
  const topIds = new Set(top.map((c) => c.id));
  return { ordered: [...top, ...byOrder.filter((c) => !topIds.has(c.id))], topIds };
}

export function lastPaymentMode(txns: Txn[]): PaymentMode {
  let latest: Txn | null = null;
  for (const t of txns) if (!latest || t.createdAt > latest.createdAt) latest = t;
  return latest?.paymentMode ?? "UPI";
}
