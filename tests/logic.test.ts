import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amountStrToPaise, applyKey, paiseToAmountStr } from "../src/components/add-entry/keypad";
import { buildImportRows, guessColumns, merchantFromNarration, parseAmountCell } from "../src/lib/csv-import";
import { addMonthsClamped, getPeriod, periodKeyFor, weekdayMon0 } from "../src/lib/dates";
import { formatCompact, formatMoney, groupIndian, parseMoney } from "../src/lib/money";
import { parseSms } from "../src/lib/sms";
import {
  budgetHealth,
  recommendedSpend,
  safeToSpendPerDay,
  suggest503020,
  totalsFor,
  underBudgetStreak,
  loggingStreak,
} from "../src/lib/stats";
import { buildSuggester, recentMerchants } from "../src/lib/suggest";
import type { Category, Txn } from "../src/lib/types";
import { nextOccurrenceAfter, occurrence } from "../src/server/recurring-math";

const cat = (id: string, name: string, type: Category["type"] = "EXPENSE"): Category => ({
  id,
  name,
  type,
  icon: "sparkles",
  color: "#000000",
  isDefault: true,
  archived: false,
  sortOrder: 0,
});
const txn = (p: Partial<Txn> & Pick<Txn, "amount" | "date">): Txn => ({
  id: Math.random().toString(36).slice(2),
  type: "EXPENSE",
  categoryId: "food",
  merchant: null,
  note: null,
  paymentMode: "UPI",
  source: "MANUAL",
  recurringId: null,
  createdAt: `${p.date}T10:00:00.000Z`,
  updatedAt: `${p.date}T10:00:00.000Z`,
  ...p,
});

describe("money", () => {
  it("formats with Indian grouping", () => {
    assert.equal(formatMoney(123456_00), "₹1,23,456");
    assert.equal(formatMoney(1234567_50), "₹12,34,567.50");
    assert.equal(formatMoney(-500_00), "−₹500");
    assert.equal(groupIndian("123456789"), "12,34,56,789");
  });
  it("compacts to K / L / Cr", () => {
    assert.equal(formatCompact(950_00), "₹950");
    assert.equal(formatCompact(12_500_00), "₹12.5K");
    assert.equal(formatCompact(3_20_000_00), "₹3.2L");
    assert.equal(formatCompact(1_10_00_000_00), "₹1.1Cr");
  });
  it("parses user input", () => {
    assert.equal(parseMoney("₹ 1,23,456.5"), 12345650);
    assert.equal(parseMoney("Rs. 450"), 45000);
    assert.equal(parseMoney("abc"), null);
  });
});

describe("keypad", () => {
  it("builds amounts and limits decimals", () => {
    let s = "";
    for (const k of ["4", "5", "0", ".", "5", "0", "9"] as const) s = applyKey(s, k);
    assert.equal(s, "450.50");
    assert.equal(amountStrToPaise(s), 45050);
    assert.equal(applyKey("0", "7"), "7");
    assert.equal(applyKey("", "."), "0.");
    assert.equal(applyKey("12", "back"), "1");
    assert.equal(paiseToAmountStr(45050), "450.5");
    assert.equal(paiseToAmountStr(45000), "450");
  });
});

describe("periods", () => {
  it("handles calendar months", () => {
    const p = getPeriod("2026-02", 1);
    assert.deepEqual([p.start, p.end, p.days], ["2026-02-01", "2026-03-01", 28]);
  });
  it("handles a salary-day reset", () => {
    assert.equal(periodKeyFor("2026-11-24", 25), "2026-10");
    assert.equal(periodKeyFor("2026-11-25", 25), "2026-11");
    const p = getPeriod("2026-12", 25);
    assert.deepEqual([p.start, p.end], ["2026-12-25", "2027-01-25"]);
  });
  it("clamps month arithmetic", () => {
    assert.equal(addMonthsClamped("2026-01-31", 1), "2026-02-28");
    assert.equal(addMonthsClamped("2024-01-31", 1), "2024-02-29");
    assert.equal(weekdayMon0("2026-11-30"), 0); // Monday
  });
});

describe("recurring schedule", () => {
  it("monthly keeps the anchor day", () => {
    assert.equal(occurrence("2026-01-31", "MONTHLY", 1), "2026-02-28");
    assert.equal(occurrence("2026-01-31", "MONTHLY", 2), "2026-03-31");
    assert.equal(nextOccurrenceAfter("2026-01-31", "MONTHLY", "2026-02-28"), "2026-03-31");
  });
  it("weekly and daily", () => {
    assert.equal(nextOccurrenceAfter("2026-11-02", "WEEKLY", "2026-11-02"), "2026-11-09");
    assert.equal(nextOccurrenceAfter("2026-11-02", "WEEKLY", "2026-11-10"), "2026-11-16");
    assert.equal(nextOccurrenceAfter("2026-11-02", "DAILY", "2026-11-05"), "2026-11-06");
  });
});

describe("bank SMS parser", () => {
  it("reads a UPI debit", () => {
    const d = parseSms("Rs.450.00 debited from A/c XX1234 on 28-11-26 to VPA swiggy@icici UPI Ref 633412345678.");
    assert.equal(d.amount, 45000);
    assert.equal(d.type, "EXPENSE");
    assert.equal(d.merchant, "Swiggy");
    assert.equal(d.date, "2026-11-28");
    assert.equal(d.paymentMode, "UPI");
  });
  it("reads a card spend and ignores the balance", () => {
    const d = parseSms(
      "INR 1,299.00 spent on HDFC Bank Credit Card XX9876 at AMAZON on 2026-11-20. Avl Limit: INR 45,000.00",
    );
    assert.equal(d.amount, 129900);
    assert.equal(d.merchant, "Amazon");
    assert.equal(d.paymentMode, "CARD");
    assert.equal(d.date, "2026-11-20");
  });
  it("reads a credit", () => {
    const d = parseSms("Your a/c XX5678 is credited with Rs 75,000.00 on 01-Nov-26 by NEFT from ACME CORP. Avl bal Rs 1,20,000");
    assert.equal(d.amount, 7500000);
    assert.equal(d.type, "INCOME");
    assert.equal(d.date, "2026-11-01");
  });
});

describe("CSV import", () => {
  const rows = [
    { "Txn Date": "05/11/2026", Narration: "UPI/123456789012/ZOMATO/zomato@hdfc/Pay", "Withdrawal Amt.": "349.00", "Deposit Amt.": "" },
    { "Txn Date": "06/11/2026", Narration: "NEFT-ACME CORP-SALARY", "Withdrawal Amt.": "", "Deposit Amt.": "75,000.00" },
    { "Txn Date": "05/11/2026", Narration: "UPI/123456789012/ZOMATO/zomato@hdfc/Pay", "Withdrawal Amt.": "349.00", "Deposit Amt.": "" },
    { "Txn Date": "bad", Narration: "???", "Withdrawal Amt.": "10", "Deposit Amt.": "" },
  ];
  it("guesses columns", () => {
    const m = guessColumns(Object.keys(rows[0]));
    assert.deepEqual(m, { date: "Txn Date", description: "Narration", debit: "Withdrawal Amt.", credit: "Deposit Amt.", amount: null });
  });
  it("parses, flags duplicates and errors", () => {
    const m = guessColumns(Object.keys(rows[0]));
    const existing = [txn({ amount: 34900, date: "2026-11-05", merchant: "Zomato" })];
    const out = buildImportRows(rows, m, existing);
    assert.equal(out[0].duplicate, true); // already in Pocket
    assert.equal(out[0].merchant, "Zomato");
    assert.equal(out[1].type, "INCOME");
    assert.equal(out[1].amount, 7500000);
    assert.equal(out[3].error, "Unreadable date");
  });
  it("handles signed amounts", () => {
    assert.equal(parseAmountCell("(1,200.00)"), -120000);
    assert.equal(parseAmountCell("500 Dr"), -50000);
    assert.equal(merchantFromNarration("POS 123456 DMART MUMBAI"), "Dmart Mumbai");
  });
});

describe("stats", () => {
  const p = getPeriod("2026-11", 1);
  const txns = [
    txn({ type: "INCOME", categoryId: "salary", amount: 100000_00, date: "2026-11-01" }),
    txn({ amount: 20000_00, date: "2026-11-03", categoryId: "rent" }),
    txn({ amount: 5000_00, date: "2026-11-10", categoryId: "food" }),
    txn({ type: "INVESTMENT", categoryId: "sip", amount: 10000_00, date: "2026-11-05" }),
  ];
  it("totals and amount left", () => {
    const t = totalsFor(txns, p);
    assert.equal(t.income, 100000_00);
    assert.equal(t.expense, 25000_00);
    assert.equal(t.left, 65000_00);
  });
  it("recommended spend falls back to 80% of income", () => {
    assert.deepEqual(recommendedSpend([], "2026-11", 100000_00), { amount: 80000_00, source: "income" });
  });
  it("budget health pacing", () => {
    const h = budgetHealth(25000_00, 80000_00, p, "2026-11-15");
    assert.equal(h.status, "under");
    assert.equal(budgetHealth(79000_00, 80000_00, p, "2026-11-15").status, "over");
    assert.equal(budgetHealth(40000_00, 80000_00, p, "2026-11-15").status, "on-track");
    assert.equal(h.remainingDays, 16); // 15th..30th inclusive: today still counts
  });
  it("safe-to-spend per day", () => {
    const s = safeToSpendPerDay({ recommended: 80000_00, expense: 25000_00, income: 100000_00, investment: 10000_00, remainingDays: 15 });
    assert.equal(s, 3666_00); // ₹55,000 over 15 days, floored to whole rupees
  });
  it("50/30/20 suggestions", () => {
    const s = suggest503020([cat("rent", "Rent"), cat("food", "Food"), cat("x", "Custom")], 100000_00);
    assert.equal(s.get("rent"), 25000_00);
    assert.equal(s.get("food"), 12000_00);
    assert.equal(s.has("x"), false);
  });
  it("under-budget streak counts completed months", () => {
    const hist = [
      txn({ type: "INCOME", amount: 100_00, date: "2026-09-01", categoryId: "s" }),
      txn({ amount: 50_00, date: "2026-09-02" }),
      txn({ type: "INCOME", amount: 100_00, date: "2026-10-01", categoryId: "s" }),
      txn({ amount: 60_00, date: "2026-10-02" }),
    ];
    assert.equal(underBudgetStreak({ txns: hist, budgets: [], monthlyIncome: 100_00, currentKey: "2026-11", resetDay: 1 }), 2);
  });
  it("logging streak", () => {
    const t = ["2026-11-28", "2026-11-29", "2026-11-30"].map((d) => txn({ amount: 1, date: d }));
    assert.equal(loggingStreak(t, "2026-11-30"), 3);
    assert.equal(loggingStreak(t, "2026-12-01"), 3); // today not logged yet still counts through yesterday
  });
});

describe("suggestions", () => {
  const cats = [cat("food", "Food"), cat("shop", "Shopping"), cat("trans", "Transport")];
  it("learns from history and built-ins", () => {
    const s = buildSuggester([txn({ amount: 1, date: "2026-11-01", merchant: "Chai Point", categoryId: "food" })], cats, []);
    assert.equal(s.suggest("chai point", "EXPENSE")?.reason, "history");
    assert.equal(s.suggest("Swiggy", "EXPENSE")?.categoryId, "food");
    assert.equal(s.suggest("Uber trip", "EXPENSE")?.categoryId, "trans");
  });
  it("rules win", () => {
    const s = buildSuggester([], cats, [{ id: "r", pattern: "swiggy", categoryId: "shop" }]);
    assert.deepEqual(s.suggest("Swiggy Instamart", "EXPENSE"), { categoryId: "shop", reason: "rule" });
  });
  it("recent merchants use the median amount", () => {
    const t = [100, 300, 200].map((a, i) => txn({ amount: a * 100, date: `2026-11-0${i + 1}`, merchant: "Swiggy" }));
    assert.equal(recentMerchants(t, "EXPENSE")[0].typicalAmount, 20000);
  });
});
