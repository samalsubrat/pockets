// Client-safe shared types. Money is always integer paise.

export const TXN_TYPES = ["EXPENSE", "INCOME", "INVESTMENT"] as const;
export type TxnType = (typeof TXN_TYPES)[number];

export const PAYMENT_MODES = ["UPI", "CARD", "CASH", "BANK"] as const;
export type PaymentMode = (typeof PAYMENT_MODES)[number];

export const TXN_SOURCES = ["MANUAL", "SMS", "CSV", "RECURRING"] as const;
export type TxnSource = (typeof TXN_SOURCES)[number];

export const FREQUENCIES = ["DAILY", "WEEKLY", "MONTHLY"] as const;
export type Frequency = (typeof FREQUENCIES)[number];

/** Calendar date, "YYYY-MM-DD". */
export type DateStr = string;
/** Budget period key, "YYYY-MM". */
export type MonthKey = string;

export interface Txn {
  id: string;
  type: TxnType;
  amount: number;
  categoryId: string;
  merchant: string | null;
  note: string | null;
  date: DateStr;
  paymentMode: PaymentMode;
  source: TxnSource;
  recurringId: string | null;
  createdAt: string;
  updatedAt: string;
  /** Present on entries still waiting in the offline outbox. */
  pending?: boolean;
}

export interface Category {
  id: string;
  name: string;
  type: TxnType;
  icon: string;
  color: string;
  isDefault: boolean;
  archived: boolean;
  sortOrder: number;
}

export interface Budget {
  id: string;
  categoryId: string;
  month: MonthKey;
  amount: number;
}

export interface MerchantRule {
  id: string;
  pattern: string;
  categoryId: string;
}

export interface RecurringRule {
  id: string;
  frequency: Frequency;
  type: TxnType;
  amount: number;
  categoryId: string;
  merchant: string | null;
  note: string | null;
  paymentMode: PaymentMode;
  startDate: DateStr;
  nextDate: DateStr;
  active: boolean;
}

export interface Settings {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
  currency: string;
  monthlyIncome: number | null;
  savingsGoal: number | null;
  budgetResetDay: number;
  timezone: string;
  notifyBudgetAlerts: boolean;
  notifyDailyReminder: boolean;
  reminderHour: number;
  onboarded: boolean;
}

export interface EarnedBadge {
  code: string;
  earnedAt: string;
}

export interface Meta {
  settings: Settings;
  categories: Category[];
  budgets: Budget[];
  rules: MerchantRule[];
  recurring: RecurringRule[];
  badges: EarnedBadge[];
  pushSubscribed: boolean;
}

/** Fields the client sends when creating/updating a transaction. */
export interface TxnInput {
  id: string;
  type: TxnType;
  amount: number;
  categoryId: string;
  merchant: string | null;
  note: string | null;
  date: DateStr;
  paymentMode: PaymentMode;
  source: TxnSource;
  recurringId: string | null;
}

export type OutboxOp =
  | { opId: string; kind: "upsert"; txn: TxnInput; ts: number }
  | { opId: string; kind: "delete"; id: string; ts: number }
  | {
      opId: string;
      kind: "recurring";
      rule: Omit<RecurringRule, "nextDate" | "active">;
      ts: number;
    };
