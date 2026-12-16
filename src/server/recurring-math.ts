import { addDays, addMonthsClamped, diffDays, parseDateStr } from "@/lib/dates";
import type { DateStr, Frequency } from "@/lib/types";

/** Occurrence n (0 = start) of a schedule. Monthly keeps the start's day-of-month, clamped. */
export function occurrence(start: DateStr, freq: Frequency, n: number): DateStr {
  if (freq === "DAILY") return addDays(start, n);
  if (freq === "WEEKLY") return addDays(start, n * 7);
  return addMonthsClamped(start, n, parseDateStr(start).d);
}

/** First occurrence strictly after `after`. */
export function nextOccurrenceAfter(start: DateStr, freq: Frequency, after: DateStr): DateStr {
  if (after < start) return start;
  if (freq === "DAILY") return addDays(after, 1);
  if (freq === "WEEKLY") return occurrence(start, freq, Math.floor(diffDays(after, start) / 7) + 1);
  let n = 0;
  while (occurrence(start, freq, n) <= after) n++;
  return occurrence(start, freq, n);
}
