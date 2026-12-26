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
