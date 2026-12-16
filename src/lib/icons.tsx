import {
  Apple,
  Baby,
  Banknote,
  Bitcoin,
  Book,
  Briefcase,
  Bus,
  CalendarSync,
  Car,
  CarTaxiFront,
  ChartCandlestick,
  ChartPie,
  Cigarette,
  Clapperboard,
  Coffee,
  Coins,
  CreditCard,
  Droplets,
  Dumbbell,
  Fuel,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  HandCoins,
  Handshake,
  HeartPulse,
  Hotel,
  House,
  Landmark,
  Laptop,
  Music,
  PawPrint,
  Percent,
  PiggyBank,
  Pill,
  Pizza,
  Plane,
  Popcorn,
  Receipt,
  Repeat,
  RotateCcw,
  Salad,
  Scissors,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Sprout,
  Stethoscope,
  Store,
  Ticket,
  TrainFront,
  TrendingUp,
  Tv,
  Utensils,
  Wallet,
  Wifi,
  Wine,
  Wrench,
  Zap,
  type LucideIcon,
} from "lucide-react";

export const ICONS: Record<string, LucideIcon> = {
  utensils: Utensils,
  pizza: Pizza,
  coffee: Coffee,
  salad: Salad,
  apple: Apple,
  "shopping-cart": ShoppingCart,
  house: House,
  hotel: Hotel,
  car: Car,
  taxi: CarTaxiFront,
  bus: Bus,
  train: TrainFront,
  plane: Plane,
  fuel: Fuel,
  zap: Zap,
  droplets: Droplets,
  wifi: Wifi,
  smartphone: Smartphone,
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  store: Store,
  clapperboard: Clapperboard,
  popcorn: Popcorn,
  ticket: Ticket,
  gamepad: Gamepad2,
  music: Music,
  tv: Tv,
  wine: Wine,
  cigarette: Cigarette,
  "heart-pulse": HeartPulse,
  stethoscope: Stethoscope,
  pill: Pill,
  dumbbell: Dumbbell,
  repeat: Repeat,
  "graduation-cap": GraduationCap,
  book: Book,
  baby: Baby,
  "paw-print": PawPrint,
  scissors: Scissors,
  wrench: Wrench,
  gift: Gift,
  handshake: Handshake,
  receipt: Receipt,
  sparkles: Sparkles,
  briefcase: Briefcase,
  laptop: Laptop,
  percent: Percent,
  "rotate-ccw": RotateCcw,
  coins: Coins,
  "hand-coins": HandCoins,
  banknote: Banknote,
  wallet: Wallet,
  "credit-card": CreditCard,
  "calendar-sync": CalendarSync,
  "trending-up": TrendingUp,
  candlestick: ChartCandlestick,
  "chart-pie": ChartPie,
  landmark: Landmark,
  gem: Gem,
  bitcoin: Bitcoin,
  "piggy-bank": PiggyBank,
  sprout: Sprout,
};

export const ICON_KEYS = Object.keys(ICONS);

export function CategoryIcon({
  icon,
  className,
  strokeWidth = 2,
}: {
  icon: string;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = ICONS[icon] ?? Sparkles;
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden />;
}

export const COLOR_SWATCHES = [
  "#f97316", // orange
  "#ef4444", // red
  "#ec4899", // pink
  "#a855f7", // purple
  "#8b5cf6", // violet
  "#6366f1", // indigo
  "#3b82f6", // blue
  "#06b6d4", // cyan
  "#14b8a6", // teal
  "#10b981", // emerald
  "#84cc16", // lime
  "#eab308", // yellow
  "#d97706", // amber
  "#78716c", // stone
  "#64748b", // slate
];
