import type { PaymentMode, TxnType } from "./types";

export interface DefaultCategory {
  name: string;
  type: TxnType;
  icon: string;
  color: string;
  /** Share of monthly income under the 50/30/20 rule (expense categories only). */
  share?: number;
  bucket?: "needs" | "wants";
}

// 50/30/20: needs 50% · wants 30% · savings & investments 20%.
export const DEFAULT_CATEGORIES: DefaultCategory[] = [
  { name: "Food", type: "EXPENSE", icon: "utensils", color: "#f97316", share: 0.12, bucket: "needs" },
  { name: "Rent", type: "EXPENSE", icon: "house", color: "#8b5cf6", share: 0.25, bucket: "needs" },
  { name: "Transport", type: "EXPENSE", icon: "car", color: "#3b82f6", share: 0.05, bucket: "needs" },
  { name: "Utilities", type: "EXPENSE", icon: "zap", color: "#eab308", share: 0.05, bucket: "needs" },
  { name: "Health", type: "EXPENSE", icon: "heart-pulse", color: "#ef4444", share: 0.03, bucket: "needs" },
  { name: "Shopping", type: "EXPENSE", icon: "shopping-bag", color: "#ec4899", share: 0.1, bucket: "wants" },
  { name: "Entertainment", type: "EXPENSE", icon: "clapperboard", color: "#a855f7", share: 0.08, bucket: "wants" },
  { name: "Subscriptions", type: "EXPENSE", icon: "repeat", color: "#06b6d4", share: 0.04, bucket: "wants" },
  { name: "Education", type: "EXPENSE", icon: "graduation-cap", color: "#6366f1", share: 0.03, bucket: "wants" },
  { name: "Misc", type: "EXPENSE", icon: "sparkles", color: "#64748b", share: 0.05, bucket: "wants" },

  { name: "Salary", type: "INCOME", icon: "briefcase", color: "#10b981" },
  { name: "Freelance", type: "INCOME", icon: "laptop", color: "#14b8a6" },
  { name: "Interest", type: "INCOME", icon: "percent", color: "#84cc16" },
  { name: "Refunds", type: "INCOME", icon: "rotate-ccw", color: "#06b6d4" },
  { name: "Gifts", type: "INCOME", icon: "gift", color: "#ec4899" },
  { name: "Other income", type: "INCOME", icon: "coins", color: "#78716c" },

  { name: "SIP", type: "INVESTMENT", icon: "calendar-sync", color: "#10b981" },
  { name: "Stocks", type: "INVESTMENT", icon: "candlestick", color: "#3b82f6" },
  { name: "Mutual Funds", type: "INVESTMENT", icon: "chart-pie", color: "#8b5cf6" },
  { name: "FD", type: "INVESTMENT", icon: "landmark", color: "#64748b" },
  { name: "Gold", type: "INVESTMENT", icon: "gem", color: "#d97706" },
  { name: "Crypto", type: "INVESTMENT", icon: "bitcoin", color: "#f97316" },
  { name: "Other", type: "INVESTMENT", icon: "piggy-bank", color: "#ec4899" },
];

/** The fallback expense category used when a category is deleted or nothing matches. */
export const FALLBACK_CATEGORY: Record<TxnType, string> = {
  EXPENSE: "Misc",
  INCOME: "Other income",
  INVESTMENT: "Other",
};

export const RULE_50_30_20 = { needs: 0.5, wants: 0.3, savings: 0.2 };

export function shareForCategory(name: string): number {
  return DEFAULT_CATEGORIES.find((c) => c.type === "EXPENSE" && c.name === name)?.share ?? 0;
}

export const PAYMENT_MODE_LABEL: Record<PaymentMode, string> = {
  UPI: "UPI",
  CARD: "Card",
  CASH: "Cash",
  BANK: "Bank",
};

export const TYPE_LABEL: Record<TxnType, string> = {
  EXPENSE: "Expense",
  INCOME: "Income",
  INVESTMENT: "Investment",
};

export const CURRENCIES = [
  { code: "INR", label: "Indian Rupee (₹)" },
  { code: "USD", label: "US Dollar ($)" },
  { code: "EUR", label: "Euro (€)" },
  { code: "GBP", label: "British Pound (£)" },
  { code: "AED", label: "UAE Dirham (AED)" },
  { code: "SGD", label: "Singapore Dollar (S$)" },
];

/**
 * Built-in merchant knowledge so suggestions work from the very first entry.
 * Keys are lowercase substrings; values are default category names.
 */
export const BUILTIN_MERCHANTS: Record<string, string> = {
  swiggy: "Food",
  zomato: "Food",
  blinkit: "Food",
  zepto: "Food",
  bigbasket: "Food",
  "instamart": "Food",
  dunzo: "Food",
  dominos: "Food",
  "domino's": "Food",
  mcdonald: "Food",
  kfc: "Food",
  starbucks: "Food",
  "chai": "Food",
  cafe: "Food",
  restaurant: "Food",
  dmart: "Food",
  "d-mart": "Food",
  grocer: "Food",
  uber: "Transport",
  ola: "Transport",
  rapido: "Transport",
  irctc: "Transport",
  redbus: "Transport",
  metro: "Transport",
  petrol: "Transport",
  fuel: "Transport",
  "indian oil": "Transport",
  hpcl: "Transport",
  bpcl: "Transport",
  fastag: "Transport",
  indigo: "Transport",
  "air india": "Transport",
  amazon: "Shopping",
  flipkart: "Shopping",
  myntra: "Shopping",
  ajio: "Shopping",
  meesho: "Shopping",
  nykaa: "Shopping",
  decathlon: "Shopping",
  ikea: "Shopping",
  croma: "Shopping",
  netflix: "Subscriptions",
  spotify: "Subscriptions",
  hotstar: "Subscriptions",
  "prime video": "Subscriptions",
  youtube: "Subscriptions",
  "apple.com": "Subscriptions",
  icloud: "Subscriptions",
  "google one": "Subscriptions",
  chatgpt: "Subscriptions",
  bookmyshow: "Entertainment",
  pvr: "Entertainment",
  inox: "Entertainment",
  steam: "Entertainment",
  airtel: "Utilities",
  jio: "Utilities",
  " vi ": "Utilities",
  vodafone: "Utilities",
  bescom: "Utilities",
  tneb: "Utilities",
  msedcl: "Utilities",
  electricity: "Utilities",
  "tata power": "Utilities",
  "adani": "Utilities",
  broadband: "Utilities",
  "act fibernet": "Utilities",
  gas: "Utilities",
  water: "Utilities",
  apollo: "Health",
  pharmeasy: "Health",
  "1mg": "Health",
  netmeds: "Health",
  pharmacy: "Health",
  medplus: "Health",
  hospital: "Health",
  clinic: "Health",
  practo: "Health",
  cultfit: "Health",
  "cult.fit": "Health",
  udemy: "Education",
  coursera: "Education",
  byju: "Education",
  unacademy: "Education",
  school: "Education",
  college: "Education",
  rent: "Rent",
  nobroker: "Rent",
  landlord: "Rent",
  zerodha: "Stocks",
  groww: "Mutual Funds",
  "kuvera": "Mutual Funds",
  "coin by zerodha": "Mutual Funds",
  sip: "SIP",
  "mutual fund": "Mutual Funds",
  wazirx: "Crypto",
  coindcx: "Crypto",
  "salary": "Salary",
};
