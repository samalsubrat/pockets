// Bank statement CSV import: column guessing, row parsing, de-duplication.

import { parseLooseDate } from "./sms";
import { normalizeMerchant, tidyMerchant } from "./suggest";
import type { DateStr, PaymentMode, Txn, TxnType } from "./types";

export interface ColumnMap {
  date: string | null;
  description: string | null;
  debit: string | null;
  credit: string | null;
  /** single signed amount column (used when debit/credit are not separate) */
  amount: string | null;
}

export function guessColumns(headers: string[]): ColumnMap {
  const find = (...res: RegExp[]) => headers.find((h) => res.some((re) => re.test(h.toLowerCase().trim()))) ?? null;
  const debit = find(/withdraw/, /debit/, /\bdr\b/, /paid out/, /money out/);
  const credit = find(/deposit/, /credit/, /\bcr\b/, /paid in/, /money in/);
  return {
    date: find(/^(txn |transaction |value )?date/, /date/),
    description: find(/narration/, /description/, /particulars/, /details/, /remarks/, /merchant/),
    debit,
    credit: credit && credit !== debit ? credit : null,
    amount: debit || credit ? null : find(/amount/, /amt/),
  };
}

export function parseAmountCell(v: unknown): number | null {
  if (v == null) return null;
  const s = String(v).trim();
  if (!s || s === "-" || /^0+(\.0+)?$/.test(s)) return null;
  const neg = /^\(.*\)$/.test(s) || /^-/.test(s) || /\bdr\b/i.test(s);
  const n = Number(s.replace(/[₹,\s()]|rs\.?|inr|cr|dr/gi, "").replace(/^-/, ""));
  if (!Number.isFinite(n) || n === 0) return null;
  const paise = Math.round(n * 100);
  return neg ? -paise : paise;
}

/** Pull a merchant out of a bank narration like "UPI/123456/SWIGGY/swiggy@icici/Payment". */
export function merchantFromNarration(desc: string): string {
  const d = desc.trim();
  const upi = d.match(/UPI[-/](?:P2[AM][-/])?(?:\d+[-/])?([^/@-]{2,40})/i);
  if (upi && !/^\d+$/.test(upi[1])) return tidyMerchant(upi[1]);
  const pos = d.match(/(?:POS|ECOM|PUR|ATW)\s*\d*\s+([A-Za-z][A-Za-z0-9 &.'*-]{2,40})/i);
  if (pos) return tidyMerchant(pos[1].replace(/\s+\d.*$/, ""));
  const neft = d.match(/(?:NEFT|IMPS|RTGS)[-/][^-/]*[-/]([A-Za-z][A-Za-z .&]{2,40})/i);
  if (neft) return tidyMerchant(neft[1]);
  return tidyMerchant(d.replace(/\d{6,}/g, "").replace(/[/_|-]+/g, " ").slice(0, 40));
}

function modeFromNarration(desc: string): PaymentMode {
  const d = desc.toLowerCase();
  if (d.includes("upi")) return "UPI";
  if (/\bpos\b|card|ecom/.test(d)) return "CARD";
  if (/\batm\b|cash/.test(d)) return "CASH";
  return "BANK";
}

export interface ImportRow {
  key: string;
  date: DateStr;
  description: string;
  merchant: string;
  amount: number; // positive paise
  type: TxnType;
  paymentMode: PaymentMode;
  duplicate: boolean;
  error?: string;
}

export function dedupeKey(date: DateStr, amount: number, merchant: string | null) {
  return `${date}|${amount}|${normalizeMerchant(merchant)}`;
}

export function buildImportRows(rows: Record<string, unknown>[], map: ColumnMap, existing: Txn[]): ImportRow[] {
  const seen = new Set(existing.map((t) => dedupeKey(t.date, t.amount, t.merchant)));
  const out: ImportRow[] = [];
  rows.forEach((r, i) => {
    const rawDate = map.date ? String(r[map.date] ?? "") : "";
    const description = map.description ? String(r[map.description] ?? "").trim() : "";
    const date = parseLooseDate(rawDate);
    let amount: number | null = null;
    let type: TxnType = "EXPENSE";
    const debit = map.debit ? parseAmountCell(r[map.debit]) : null;
    const credit = map.credit ? parseAmountCell(r[map.credit]) : null;
    if (debit) {
      amount = Math.abs(debit);
      type = "EXPENSE";
    } else if (credit) {
      amount = Math.abs(credit);
      type = "INCOME";
    } else if (map.amount) {
      const a = parseAmountCell(r[map.amount]);
      if (a) {
        amount = Math.abs(a);
        type = a < 0 ? "EXPENSE" : "INCOME";
      }
    }
    if (!rawDate && !description && amount == null) return; // blank line
    const merchant = description ? merchantFromNarration(description) : "";
    const key = date && amount ? dedupeKey(date, amount, merchant) : `row-${i}`;
    const duplicate = seen.has(key);
    if (date && amount) seen.add(key); // also dedupe within the file
    out.push({
      key: `${i}`,
      date: date ?? "",
      description,
      merchant,
      amount: amount ?? 0,
      type,
      paymentMode: modeFromNarration(description),
      duplicate,
      error: !date ? "Unreadable date" : !amount ? "No amount" : undefined,
    });
  });
  return out;
}
