import {
  ArrowLeftRight,
  ChartNoAxesColumn,
  House,
  PiggyBank,
  Shapes,
  Target,
  TrendingUp,
  User,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Bottom tab bar (mobile). */
export const TABS: NavItem[] = [
  { href: "/", label: "Home", icon: House },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/insights", label: "Insights", icon: ChartNoAxesColumn },
  { href: "/investments", label: "Investments", icon: TrendingUp },
  { href: "/profile", label: "Profile", icon: User },
];

/** Sidebar (desktop) adds the secondary screens. */
export const SIDEBAR: NavItem[] = [
  ...TABS.slice(0, 4),
  { href: "/budgets", label: "Budgets", icon: PiggyBank },
  { href: "/categories", label: "Categories", icon: Shapes },
  { href: "/goals", label: "Goals & badges", icon: Target },
  TABS[4],
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
