import type { MonthKey } from './types';

/**
 * India Standard Time is a fixed UTC+05:30 with no daylight saving, so a
 * constant offset is exact. This avoids a timezone library for now; revisit if
 * we ever support users outside India.
 */
const IST_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export interface CalendarDate {
  year: number;
  /** 1–12 (not JavaScript's 0–11). */
  month: number;
  day: number;
}

/** Converts a UTC ISO-8601 instant to the calendar date it falls on in IST. */
export function toIstDate(isoInstant: string): CalendarDate {
  const utcMs = Date.parse(isoInstant);
  if (Number.isNaN(utcMs)) {
    throw new RangeError(`Invalid ISO date: ${isoInstant}`);
  }
  // Shift the instant by +05:30, then read UTC fields: the UTC clock now shows IST.
  const shifted = new Date(utcMs + IST_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

export function monthKeyOf(isoInstant: string): MonthKey {
  const { year, month } = toIstDate(isoInstant);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function daysInMonth(year: number, month: number): number {
  // Day 0 of the next month is the last day of this one; handles leap years.
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Days left in the IST month, counting today. Always ≥ 1. */
export function daysRemainingInMonth(nowIso: string): number {
  const { year, month, day } = toIstDate(nowIso);
  return daysInMonth(year, month) - day + 1;
}

/** The `count` month keys ending with the current IST month, oldest first. */
export function recentMonthKeys(nowIso: string, count: number): MonthKey[] {
  const { year, month } = toIstDate(nowIso);
  const keys: MonthKey[] = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    // Work in a zero-based month index so year rollover is plain arithmetic.
    const index = year * 12 + (month - 1) - offset;
    const y = Math.floor(index / 12);
    const m = (index % 12) + 1;
    keys.push(`${y}-${String(m).padStart(2, '0')}`);
  }
  return keys;
}

/** Hour of the day (0–23) in IST, e.g. for a time-of-day greeting. */
export function istHour(isoInstant: string): number {
  const utcMs = Date.parse(isoInstant);
  if (Number.isNaN(utcMs)) {
    throw new RangeError(`Invalid ISO date: ${isoInstant}`);
  }
  return new Date(utcMs + IST_OFFSET_MS).getUTCHours();
}

const MONTH_ABBR = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Short month name for a month key: "2026-12" → "Dec". */
export function monthAbbr(month: MonthKey): string {
  const index = Number(month.slice(5, 7)) - 1;
  const name = MONTH_ABBR[index];
  if (!name) {
    throw new RangeError(`Invalid month key: ${month}`);
  }
  return name;
}

/** IST calendar date as "12 Dec" — hand-written so output is identical everywhere. */
export function formatShortDate(isoInstant: string): string {
  const { month, day } = toIstDate(isoInstant);
  return `${day} ${MONTH_ABBR[month - 1]}`;
}

/** `YYYY-MM-DD` for the IST calendar day an instant falls on. */
export function dayKeyOf(isoInstant: string): string {
  const { year, month, day } = toIstDate(isoInstant);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(
    2,
    '0',
  )}`;
}

const WEEKDAY_ABBR = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

/** "Today", "Yesterday", or e.g. "Fri, 12 Dec" for an IST day key. */
export function formatDayHeading(dayKey: string, nowIso: string): string {
  const [year, month, day] = dayKey.split('-').map(Number);
  // Midnight UTC of that calendar date; only used for whole-day arithmetic.
  const target = Date.UTC(year, month - 1, day);
  const today = toIstDate(nowIso);
  const daysAgo = Math.round(
    (Date.UTC(today.year, today.month - 1, today.day) - target) / 86_400_000,
  );
  if (daysAgo === 0) {
    return 'Today';
  }
  if (daysAgo === 1) {
    return 'Yesterday';
  }
  const weekday = WEEKDAY_ABBR[new Date(target).getUTCDay()];
  const label = `${weekday}, ${day} ${MONTH_ABBR[month - 1]}`;
  return year === today.year ? label : `${label} ${year}`;
}

/** IST clock time as "1:25 pm" — hand-written so output is identical everywhere. */
export function formatIstTime(isoInstant: string): string {
  const utcMs = Date.parse(isoInstant);
  if (Number.isNaN(utcMs)) {
    throw new RangeError(`Invalid ISO date: ${isoInstant}`);
  }
  const ist = new Date(utcMs + IST_OFFSET_MS);
  const hours = ist.getUTCHours();
  const minutes = String(ist.getUTCMinutes()).padStart(2, '0');
  return `${hours % 12 === 0 ? 12 : hours % 12}:${minutes} ${
    hours < 12 ? 'am' : 'pm'
  }`;
}

// ---------------------------------------------------------------------------
// Choosing the date of a spend or income (T8: back-dating).
// ---------------------------------------------------------------------------

/**
 * How far back a spend or income can be dated: the current IST month and the
 * 12 before it, as whole months. Long enough to catch up on a forgotten month
 * or a year-end review; short enough that a mistyped year can't quietly drop
 * an entry somewhere nobody looks. Whole months (not "today minus a year")
 * keep the calendar simple: the earliest month is fully choosable.
 */
export const BACKDATE_LIMIT_MONTHS = 12;

/**
 * How far ahead of "now" a stored date may be. Not zero: the screen computes
 * "now" a moment before the repository checks it, and the two clocks can
 * differ slightly. Five minutes matches the capture ingest allowance.
 */
export const FUTURE_SKEW_ALLOWANCE_MS = 5 * 60 * 1000;

/** Hour (IST) a back-dated entry is stamped with. See `occurredAtForEntryDate`. */
const BACKDATED_HOUR_IST = 12;

export function isValidCalendarDate(date: CalendarDate): boolean {
  return (
    Number.isInteger(date.year) &&
    Number.isInteger(date.month) &&
    Number.isInteger(date.day) &&
    date.month >= 1 &&
    date.month <= 12 &&
    date.day >= 1 &&
    date.day <= daysInMonth(date.year, date.month)
  );
}

/** Negative if `a` is before `b`, 0 if the same day, positive if after. */
export function compareCalendarDates(a: CalendarDate, b: CalendarDate): number {
  return a.year - b.year || a.month - b.month || a.day - b.day;
}

export function isSameCalendarDate(a: CalendarDate, b: CalendarDate): boolean {
  return compareCalendarDates(a, b) === 0;
}

/** The calendar date `days` after (or before, if negative) `date`. */
export function addCalendarDays(
  date: CalendarDate,
  days: number,
): CalendarDate {
  // Date.UTC normalises overflow (32 Jan → 1 Feb), so this handles month and
  // year ends and leap days without special cases.
  const shifted = new Date(
    Date.UTC(date.year, date.month - 1, date.day + days),
  );
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  };
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: CalendarDate): number {
  return new Date(Date.UTC(date.year, date.month - 1, date.day)).getUTCDay();
}

/** The earliest date a spend or income can be given, as seen at `nowIso`. */
export function earliestEntryDate(nowIso: string): CalendarDate {
  const { year, month } = toIstDate(nowIso);
  const index = year * 12 + (month - 1) - BACKDATE_LIMIT_MONTHS;
  return { year: Math.floor(index / 12), month: (index % 12) + 1, day: 1 };
}

/** True for a real IST day from `earliestEntryDate` up to today. */
export function isChoosableEntryDate(
  date: CalendarDate,
  nowIso: string,
): boolean {
  return (
    isValidCalendarDate(date) &&
    compareCalendarDates(date, toIstDate(nowIso)) <= 0 &&
    compareCalendarDates(date, earliestEntryDate(nowIso)) >= 0
  );
}

/**
 * The instant to store for an entry the user dated `date` (an IST day).
 *
 * - **Today:** `nowIso` itself, so a spend logged as it happens keeps its real
 *   time and sorts above earlier ones.
 * - **A past day:** 12:00 noon IST that day. The time is unknown, and noon is
 *   the safest guess: it is 5½+ hours from either midnight, so no rounding or
 *   offset slip can move it into a neighbouring day or month. It is plainly a
 *   placeholder rather than an invented "real" time.
 *
 * Throws for a future day, a day before the limit or a non-existent date.
 */
export function occurredAtForEntryDate(
  date: CalendarDate,
  nowIso: string,
): string {
  if (!isChoosableEntryDate(date, nowIso)) {
    throw new RangeError('That date can’t be chosen');
  }
  if (isSameCalendarDate(date, toIstDate(nowIso))) {
    return nowIso;
  }
  return new Date(
    Date.UTC(date.year, date.month - 1, date.day, BACKDATED_HOUR_IST) -
      IST_OFFSET_MS,
  ).toISOString();
}

export type EntryDateProblem = 'invalid' | 'future' | 'too_old';

/**
 * A full ISO-8601 instant with an explicit zone ("Z" or "+05:30"). Looser
 * forms such as "2026-12-01" or "Dec 1 2026" are refused: their meaning
 * depends on the engine's local zone, and stored as given they would break
 * the string ordering of `occurred_at`.
 */
const ISO_INSTANT =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * Why a stored `occurredAt` isn't acceptable for a new or re-dated entry, or
 * null if it is. Allows `FUTURE_SKEW_ALLOWANCE_MS` of clock difference.
 */
export function entryOccurredAtProblem(
  occurredAt: string,
  nowIso: string,
): EntryDateProblem | null {
  const ms = Date.parse(occurredAt);
  if (!ISO_INSTANT.test(occurredAt) || Number.isNaN(ms)) {
    return 'invalid';
  }
  if (ms > Date.parse(nowIso) + FUTURE_SKEW_ALLOWANCE_MS) {
    return 'future';
  }
  if (
    compareCalendarDates(toIstDate(occurredAt), earliestEntryDate(nowIso)) < 0
  ) {
    return 'too_old';
  }
  return null;
}

/**
 * The instant to store for an accepted `occurredAt` (check it with
 * `entryOccurredAtProblem` first): normalised to UTC with milliseconds, so
 * stored strings sort in time order, and capped at `nowIso`. The cap matters
 * at 23:59 IST on the last day of a month: the skew allowance must not move
 * an entry into tomorrow or next month.
 */
export function storedEntryOccurredAt(
  occurredAt: string,
  nowIso: string,
): string {
  return new Date(
    Math.min(Date.parse(occurredAt), Date.parse(nowIso)),
  ).toISOString();
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

/** "Tuesday, 15 December 2026": for screen readers and anywhere space allows. */
export function formatLongDate(date: CalendarDate): string {
  return `${WEEKDAY_NAMES[weekdayOf(date)]}, ${date.day} ${
    MONTH_NAMES[date.month - 1]
  } ${date.year}`;
}

/** "December 2026". */
export function formatMonthYear(year: number, month: number): string {
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

/** "Tue, 15 Dec", with the year added when it isn't `currentYear`. */
export function formatChipDate(
  date: CalendarDate,
  currentYear: number,
): string {
  const label = `${WEEKDAY_ABBR[weekdayOf(date)]}, ${date.day} ${
    MONTH_ABBR[date.month - 1]
  }`;
  return date.year === currentYear ? label : `${label} ${date.year}`;
}

/**
 * A month as calendar rows, Sunday first (the usual layout on Indian phone
 * calendars). Each row has 7 cells; days outside the month are null.
 */
export function monthGrid(
  year: number,
  month: number,
): (CalendarDate | null)[][] {
  const leading = weekdayOf({ year, month, day: 1 });
  const total = daysInMonth(year, month);
  const cells: (CalendarDate | null)[] = Array.from(
    { length: leading },
    () => null,
  );
  for (let day = 1; day <= total; day++) {
    cells.push({ year, month, day });
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  const rows: (CalendarDate | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    rows.push(cells.slice(i, i + 7));
  }
  return rows;
}
