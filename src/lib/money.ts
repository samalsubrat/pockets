// Money helpers. Amounts are integer paise; display uses Indian digit grouping (1,23,456).

let activeCurrency = "INR";

export function setCurrency(code: string) {
  activeCurrency = code || "INR";
}
export function getCurrency() {
  return activeCurrency;
}

const formatters = new Map<string, Intl.NumberFormat>();
function fmt(key: string, make: () => Intl.NumberFormat) {
  let f = formatters.get(key);
  if (!f) {
    f = make();
    formatters.set(key, f);
  }
  return f;
}

export function currencySymbol(code = activeCurrency) {
  const parts = fmt(`sym:${code}`, () =>
    new Intl.NumberFormat("en-IN", { style: "currency", currency: code }),
  ).formatToParts(0);
  return parts.find((p) => p.type === "currency")?.value ?? "₹";
}

/** ₹1,23,456 (or ₹1,23,456.50 when there are paise). */
export function formatMoney(
  paise: number,
  opts: { sign?: boolean; decimals?: "auto" | "always" | "never" } = {},
) {
  const { sign = false, decimals = "auto" } = opts;
  const rupees = Math.abs(paise) / 100;
  const hasPaise = Math.abs(paise) % 100 !== 0;
  const digits = decimals === "always" ? 2 : decimals === "never" ? 0 : hasPaise ? 2 : 0;
  const s = fmt(`m:${activeCurrency}:${digits}`, () =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: activeCurrency,
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  ).format(rupees);
  if (paise < 0) return `−${s}`;
  if (sign && paise > 0) return `+${s}`;
  return s;
}

/** Compact Indian notation for chart axes: ₹950, ₹12.5K, ₹3.2L, ₹1.1Cr. */
export function formatCompact(paise: number) {
  const r = Math.abs(paise) / 100;
  const sym = currencySymbol();
  const neg = paise < 0 ? "−" : "";
  const trim = (n: number) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, ""));
  if (activeCurrency !== "INR") {
    if (r >= 1e6) return `${neg}${sym}${trim(r / 1e6)}M`;
    if (r >= 1e3) return `${neg}${sym}${trim(r / 1e3)}K`;
    return `${neg}${sym}${Math.round(r)}`;
  }
  if (r >= 1e7) return `${neg}${sym}${trim(r / 1e7)}Cr`;
  if (r >= 1e5) return `${neg}${sym}${trim(r / 1e5)}L`;
  if (r >= 1e3) return `${neg}${sym}${trim(r / 1e3)}K`;
  return `${neg}${sym}${Math.round(r)}`;
}

/** Group an integer-rupee digit string Indian style: "123456" -> "1,23,456". */
export function groupIndian(intDigits: string) {
  const s = intDigits.replace(/^0+(?=\d)/, "");
  if (s.length <= 3) return s;
  const last3 = s.slice(-3);
  const rest = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return `${rest},${last3}`;
}

/** Parse user text like "1,23,456.50" / "₹ 450" / "450.5" into paise. */
export function parseMoney(input: string | number | null | undefined): number | null {
  if (input == null) return null;
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 100) : null;
  const cleaned = input.replace(/[₹,\s]|rs\.?|inr/gi, "").trim();
  if (!cleaned || !/^-?\d*(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}

/** Paise -> plain rupee string for inputs/CSV ("1234.5" style, no grouping). */
export function paiseToRupeeString(paise: number) {
  const r = paise / 100;
  return Number.isInteger(r) ? r.toString() : r.toFixed(2);
}

export function percent(n: number, digits = 0) {
  if (!Number.isFinite(n)) return "—";
  return `${(n * 100).toFixed(digits)}%`;
}

/** Per-entry ceiling: ₹2,00,00,000 (₹2 Cr). Fits in a 32-bit Postgres INT as paise. */
export const MAX_AMOUNT_PAISE = 2_00_00_000_00;
