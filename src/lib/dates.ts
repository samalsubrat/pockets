// Pure calendar-date helpers working on "YYYY-MM-DD" strings (no timezones involved).
// Budget periods ("months") start on the user's budget reset day.

import type { DateStr, MonthKey } from "./types";

const pad = (n: number) => String(n).padStart(2, "0");

export function toDateStr(d: Date): DateStr {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Today in the device's local timezone. */
export function todayStr(): DateStr {
  return toDateStr(new Date());
}

/** Today in a given IANA timezone (server side). */
export function todayInTz(tz: string, now = new Date()): DateStr {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(now);
    return parts; // en-CA formats as YYYY-MM-DD
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function hourInTz(tz: string, now = new Date()): number {
  try {
    return Number(
      new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", hourCycle: "h23" }).format(now),
    );
  } catch {
    return now.getUTCHours();
  }
}

export function parseDateStr(s: DateStr) {
  const [y, m, d] = s.split("-").map(Number);
  return { y, m, d };
}

function utc(s: DateStr) {
  const { y, m, d } = parseDateStr(s);
  return Date.UTC(y, m - 1, d);
}

function fromUtc(ms: number): DateStr {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function addDays(s: DateStr, n: number): DateStr {
  return fromUtc(utc(s) + n * 86_400_000);
}

export function diffDays(a: DateStr, b: DateStr) {
  return Math.round((utc(a) - utc(b)) / 86_400_000);
}

/** 0 = Monday … 6 = Sunday */
export function weekdayMon0(s: DateStr) {
  return (new Date(utc(s)).getUTCDay() + 6) % 7;
}

export function daysInMonth(y: number, m: number) {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Same day-of-month n months later, clamped to month end (Jan 31 + 1 → Feb 28). */
export function addMonthsClamped(s: DateStr, n: number, anchorDay?: number): DateStr {
  const { y, m, d } = parseDateStr(s);
  const total = y * 12 + (m - 1) + n;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(anchorDay ?? d, daysInMonth(ny, nm));
  return `${ny}-${pad(nm)}-${pad(day)}`;
}

export function dateToDb(s: DateStr) {
  return new Date(`${s}T00:00:00.000Z`);
}
export function dbToDate(d: Date): DateStr {
  return d.toISOString().slice(0, 10);
}

// ───────────── Budget periods ─────────────

export interface Period {
  key: MonthKey;
  /** inclusive */
  start: DateStr;
  /** exclusive */
  end: DateStr;
  days: number;
}

export function monthKeyOf(y: number, m: number): MonthKey {
  return `${y}-${pad(m)}`;
}

export function shiftMonthKey(key: MonthKey, n: number): MonthKey {
  const [y, m] = key.split("-").map(Number);
  const total = y * 12 + (m - 1) + n;
  return monthKeyOf(Math.floor(total / 12), (total % 12) + 1);
}

export function getPeriod(key: MonthKey, resetDay = 1): Period {
  const [y, m] = key.split("-").map(Number);
  const rd = Math.min(Math.max(1, resetDay), 28);
  const start = `${y}-${pad(m)}-${pad(rd)}`;
  const next = shiftMonthKey(key, 1);
  const end = `${next}-${pad(rd)}`;
  return { key, start, end, days: diffDays(end, start) };
}

/** Which budget period a date falls in. */
export function periodKeyFor(date: DateStr, resetDay = 1): MonthKey {
  const { y, m, d } = parseDateStr(date);
  const rd = Math.min(Math.max(1, resetDay), 28);
  const key = monthKeyOf(y, m);
  return d >= rd ? key : shiftMonthKey(key, -1);
}

export function inPeriod(date: DateStr, p: Period) {
  return date >= p.start && date < p.end;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export const WEEKDAY_LABELS = WEEKDAYS;

export function monthLabel(key: MonthKey, long = false) {
  const [y, m] = key.split("-").map(Number);
  return `${(long ? MONTHS_LONG : MONTHS)[m - 1]} ${y}`;
}
export function monthShort(key: MonthKey) {
  const [, m] = key.split("-").map(Number);
  return MONTHS[m - 1];
}

export function periodRangeLabel(p: Period) {
  const s = parseDateStr(p.start);
  const e = parseDateStr(addDays(p.end, -1));
  return `${s.d} ${MONTHS[s.m - 1]} – ${e.d} ${MONTHS[e.m - 1]}`;
}

/** "Today", "Yesterday", "Mon, 3 Nov" or "3 Nov 2025". */
export function friendlyDate(s: DateStr, today = todayStr()) {
  const diff = diffDays(today, s);
  if (diff === 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff === -1) return "Tomorrow";
  const { y, m, d } = parseDateStr(s);
  const ty = parseDateStr(today).y;
  if (y === ty && diff > 0 && diff < 7) return `${WEEKDAYS[weekdayMon0(s)]}, ${d} ${MONTHS[m - 1]}`;
  return y === ty ? `${d} ${MONTHS[m - 1]}` : `${d} ${MONTHS[m - 1]} ${y}`;
}

export function shortDate(s: DateStr) {
  const { d, m } = parseDateStr(s);
  return `${d} ${MONTHS[m - 1]}`;
}
