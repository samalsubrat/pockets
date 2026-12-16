// Parses Indian bank / UPI alert SMS into a draft entry. Never saves anything by itself.

import { todayStr } from "./dates";
import { tidyMerchant } from "./suggest";
import type { DateStr, PaymentMode, TxnType } from "./types";

export interface SmsDraft {
  amount: number | null; // paise
  type: TxnType;
  merchant: string | null;
  date: DateStr;
  paymentMode: PaymentMode;
  confidence: "high" | "low";
}

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");

function normYear(y: number) {
  return y < 100 ? 2000 + y : y;
}

function validDate(y: number, m: number, d: number): DateStr | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

export function parseLooseDate(text: string): DateStr | null {
  // 2026-11-04
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  // 04-11-26, 04/11/2026, 04.11.26 (Indian day-first)
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m) return validDate(normYear(+m[3]), +m[2], +m[1]);
  // 04-Nov-26, 04 Nov 2026, 04Nov26
  m = text.match(/\b(\d{1,2})[-\s/]?([A-Za-z]{3,4})[-\s/,]*'?(\d{2,4})\b/);
  if (m && MONTHS[m[2].toLowerCase()]) return validDate(normYear(+m[3]), MONTHS[m[2].toLowerCase()], +m[1]);
  // Nov 04, 2026
  m = text.match(/\b([A-Za-z]{3,4})\s+(\d{1,2}),?\s+(\d{4})\b/);
  if (m && MONTHS[m[1].toLowerCase()]) return validDate(+m[3], MONTHS[m[1].toLowerCase()], +m[2]);
  return null;
}

const AMOUNT_RE = /(?:rs\.?|inr|₹)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/gi;

export function parseSms(raw: string): SmsDraft {
  const text = raw.replace(/\s+/g, " ").trim();
  const lower = text.toLowerCase();

  // Amount: first currency-tagged number that isn't an "available balance".
  let amount: number | null = null;
  for (const match of text.matchAll(AMOUNT_RE)) {
    const before = lower.slice(Math.max(0, (match.index ?? 0) - 25), match.index ?? 0);
    if (/(avl|available|bal|balance|limit)\b[^.]*$/.test(before)) continue;
    const n = Number(match[1].replace(/,/g, ""));
    if (Number.isFinite(n) && n > 0) {
      amount = Math.round(n * 100);
      break;
    }
  }

  const credit = /\b(credited|received|deposited|refund(ed)?|cashback|credit(ed)? to your)\b/.test(lower);
  const debit = /\b(debited|spent|paid|sent|withdrawn|purchase|txn of|payment of|charged|debit)\b/.test(lower);
  const type: TxnType = credit && !debit ? "INCOME" : credit && debit ? (lower.indexOf("credited") < lower.indexOf("debited") ? "INCOME" : "EXPENSE") : "EXPENSE";

  let paymentMode: PaymentMode = "BANK";
  if (/\bupi\b|vpa|@[a-z]+\b/.test(lower)) paymentMode = "UPI";
  else if (/credit card|debit card|\bcard\b/.test(lower)) paymentMode = "CARD";
  else if (/\batm\b|cash/.test(lower)) paymentMode = "CASH";

  const merchant = extractMerchant(text, type);
  const date = parseLooseDate(text) ?? todayStr();

  return {
    amount,
    type,
    merchant,
    date,
    paymentMode,
    confidence: amount && merchant ? "high" : "low",
  };
}

function cleanMerchant(s: string | undefined | null) {
  if (!s) return null;
  let m = s
    .replace(/\b(on|via|ref|upi|txn|avl|bal|info|a\/c|ac|dated|from|for|using)\b.*$/i, "")
    .replace(/[.,;:-]+$/, "")
    .trim();
  // VPA like swiggy.upi@axisbank / paytm-12345@paytm -> swiggy / paytm
  if (m.includes("@")) {
    m = m.split("@")[0].replace(/[._-]?(upi|pay|payment|online|ltd|pvt)?\d*$/i, "").replace(/[._-]+/g, " ");
  }
  m = m.replace(/\s{2,}/g, " ").trim();
  if (m.length < 2 || /^\d+$/.test(m) || /^x+\d*$/i.test(m)) return null;
  return tidyMerchant(m);
}

function extractMerchant(text: string, type: TxnType): string | null {
  const patterns: RegExp[] =
    type === "INCOME"
      ? [/\bfrom\s+(?:vpa\s+)?([A-Za-z0-9@._&' -]{2,40})/i, /\bby\s+([A-Za-z0-9@._&' -]{2,40})/i]
      : [
          /\bto\s+vpa\s+([A-Za-z0-9@._-]{3,60})/i,
          /\bat\s+([A-Za-z0-9@._&'* -]{2,40}?)(?:\s+on\b|\s+for\b|\.|,|$)/i,
          /\b(?:paid|sent)\s+to\s+([A-Za-z0-9@._&' -]{2,40}?)(?:\s+on\b|\s+via\b|\.|,|$)/i,
          /;\s*([A-Za-z0-9@._&' -]{2,40}?)\s+credited/i,
          /\bto\s+([A-Za-z0-9@._&' -]{2,40}?)(?:\s+on\b|\s+ref\b|\s+via\b|\.|,|$)/i,
          /\btowards\s+([A-Za-z0-9@._&' -]{2,40}?)(?:\s+on\b|\.|,|$)/i,
          /UPI\/(?:P2[AM]|DR|CR)?\/?\d*\/([A-Za-z0-9 ._&-]{2,40})/i,
        ];
  for (const re of patterns) {
    const m = text.match(re);
    const cleaned = cleanMerchant(m?.[1]);
    if (cleaned && !/^(your|a\/c|ac|account|xx)/i.test(cleaned)) return cleaned;
  }
  return null;
}
