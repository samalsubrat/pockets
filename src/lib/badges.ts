// Badge catalogue (client-safe). Evaluation happens on the server.

export interface BadgeDef {
  code: string;
  title: string;
  description: string;
  icon: string; // key in ICONS
  color: string;
}

export const BADGES: BadgeDef[] = [
  { code: "first-entry", title: "First step", description: "Logged your first entry", icon: "sprout", color: "#10b981" },
  { code: "streak-7", title: "7-day streak", description: "Logged entries 7 days in a row", icon: "zap", color: "#f97316" },
  { code: "streak-30", title: "30-day streak", description: "Logged entries 30 days in a row", icon: "gem", color: "#8b5cf6" },
  { code: "under-budget-1", title: "On budget", description: "Finished a month under budget", icon: "piggy-bank", color: "#06b6d4" },
  { code: "under-budget-3", title: "Budget pro", description: "3 months in a row under budget", icon: "landmark", color: "#6366f1" },
  { code: "first-investment", title: "Investor", description: "Recorded your first investment", icon: "trending-up", color: "#84cc16" },
  { code: "saver-20", title: "Super saver", description: "Saved 20%+ of income in a month", icon: "hand-coins", color: "#d97706" },
];

export const BADGE_BY_CODE = new Map(BADGES.map((b) => [b.code, b]));
