import { z } from "zod";
import { MAX_AMOUNT_PAISE } from "./money";
import { FREQUENCIES, PAYMENT_MODES, TXN_SOURCES, TXN_TYPES } from "./types";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
const monthKey = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Expected YYYY-MM");
const id = z.string().min(8).max(64).regex(/^[A-Za-z0-9_-]+$/);
const amount = z.number().int().positive().max(MAX_AMOUNT_PAISE);
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const txnInputSchema = z.object({
  id,
  type: z.enum(TXN_TYPES),
  amount,
  categoryId: id,
  merchant: z.string().trim().max(80).nullable(),
  note: z.string().trim().max(500).nullable(),
  date: dateStr,
  paymentMode: z.enum(PAYMENT_MODES),
  source: z.enum(TXN_SOURCES).default("MANUAL"),
  recurringId: id.nullable().default(null),
});

export const recurringInputSchema = z.object({
  id,
  frequency: z.enum(FREQUENCIES),
  type: z.enum(TXN_TYPES),
  amount,
  categoryId: id,
  merchant: z.string().trim().max(80).nullable(),
  note: z.string().trim().max(500).nullable(),
  paymentMode: z.enum(PAYMENT_MODES),
  startDate: dateStr,
});

export const syncSchema = z.object({
  ops: z
    .array(
      z.discriminatedUnion("kind", [
        z.object({ opId: z.string().max(64), kind: z.literal("upsert"), txn: txnInputSchema, ts: z.number() }),
        z.object({ opId: z.string().max(64), kind: z.literal("delete"), id, ts: z.number() }),
        z.object({ opId: z.string().max(64), kind: z.literal("recurring"), rule: recurringInputSchema, ts: z.number() }),
      ]),
    )
    .max(500),
});

export const categorySchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(TXN_TYPES),
  icon: z.string().min(1).max(40),
  color: hex,
});

export const categoryPatchSchema = categorySchema.partial().extend({
  archived: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(10_000).optional(),
});

export const budgetsPutSchema = z.object({
  month: monthKey,
  items: z.array(z.object({ categoryId: id, amount: z.number().int().min(0).max(MAX_AMOUNT_PAISE) })).max(200),
});

export const budgetsCopySchema = z.object({ from: monthKey, to: monthKey });

export const ruleSchema = z.object({
  pattern: z.string().trim().toLowerCase().min(2).max(60),
  categoryId: id,
});

export const settingsPatchSchema = z.object({
  name: z.string().trim().max(60).nullable().optional(),
  currency: z.enum(["INR", "USD", "EUR", "GBP", "AED", "SGD"]).optional(),
  monthlyIncome: z.number().int().min(0).max(MAX_AMOUNT_PAISE).nullable().optional(),
  savingsGoal: z.number().int().min(0).max(MAX_AMOUNT_PAISE).nullable().optional(),
  budgetResetDay: z.number().int().min(1).max(28).optional(),
  timezone: z.string().max(64).optional(),
  notifyBudgetAlerts: z.boolean().optional(),
  notifyDailyReminder: z.boolean().optional(),
  reminderHour: z.number().int().min(0).max(23).optional(),
  onboarded: z.boolean().optional(),
});

export const pushSubscribeSchema = z.object({
  endpoint: z.url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }),
});

export const recurringPatchSchema = z.object({ active: z.boolean() });

export { dateStr, monthKey };
