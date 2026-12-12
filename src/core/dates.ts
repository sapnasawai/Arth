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
