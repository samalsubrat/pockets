import "server-only";
import { dbToDate } from "@/lib/dates";
import type {
  Budget,
  Category,
  MerchantRule,
  RecurringRule,
  Settings,
  Txn,
} from "@/lib/types";
import type {
  Budget as DbBudget,
  Category as DbCategory,
  MerchantRule as DbRule,
  RecurringRule as DbRecurring,
  Transaction as DbTxn,
  User as DbUser,
} from "@/generated/prisma/client";

export const txnOut = (t: DbTxn): Txn => ({
  id: t.id,
  type: t.type,
  amount: t.amount,
  categoryId: t.categoryId,
  merchant: t.merchant,
  note: t.note,
  date: dbToDate(t.date),
  paymentMode: t.paymentMode,
  source: t.source,
  recurringId: t.recurringId,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});

export const categoryOut = (c: DbCategory): Category => ({
  id: c.id,
  name: c.name,
  type: c.type,
  icon: c.icon,
  color: c.color,
  isDefault: c.isDefault,
  archived: c.archived,
  sortOrder: c.sortOrder,
});

export const budgetOut = (b: DbBudget): Budget => ({ id: b.id, categoryId: b.categoryId, month: b.month, amount: b.amount });

export const ruleOut = (r: DbRule): MerchantRule => ({ id: r.id, pattern: r.pattern, categoryId: r.categoryId });

export const recurringOut = (r: DbRecurring): RecurringRule => ({
  id: r.id,
  frequency: r.frequency,
  type: r.type,
  amount: r.amount,
  categoryId: r.categoryId,
  merchant: r.merchant,
  note: r.note,
  paymentMode: r.paymentMode,
  startDate: dbToDate(r.startDate),
  nextDate: dbToDate(r.nextDate),
  active: r.active,
});

export const settingsOut = (u: DbUser): Settings => ({
  id: u.id,
  name: u.name,
  email: u.email,
  image: u.image,
  currency: u.currency,
  monthlyIncome: u.monthlyIncome,
  savingsGoal: u.savingsGoal,
  budgetResetDay: u.budgetResetDay,
  timezone: u.timezone,
  notifyBudgetAlerts: u.notifyBudgetAlerts,
  notifyDailyReminder: u.notifyDailyReminder,
  reminderHour: u.reminderHour,
  onboarded: u.onboarded,
});
