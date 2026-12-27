import {
  addCalendarDays,
  compareCalendarDates,
  dayKeyOf,
  earliestEntryDate,
  entryOccurredAtProblem,
  formatChipDate,
  formatLongDate,
  formatMonthYear,
  isChoosableEntryDate,
  isValidCalendarDate,
  monthGrid,
  monthKeyOf,
  occurredAtForEntryDate,
  storedEntryOccurredAt,
  toIstDate,
  weekdayOf,
} from '../dates';

// 27 Dec 2026, 14:00 IST. Synthetic.
const NOW = '2026-12-27T08:30:00.000Z';
const d = (year: number, month: number, day: number) => ({ year, month, day });

describe('calendar date helpers', () => {
  it('validates real dates, including leap days', () => {
    expect(isValidCalendarDate(d(2028, 2, 29))).toBe(true);
    expect(isValidCalendarDate(d(2026, 2, 29))).toBe(false);
    expect(isValidCalendarDate(d(2100, 2, 29))).toBe(false); // century, not leap
    expect(isValidCalendarDate(d(2000, 2, 29))).toBe(true); // every 400 years
    expect(isValidCalendarDate(d(2026, 4, 31))).toBe(false);
    expect(isValidCalendarDate(d(2026, 13, 1))).toBe(false);
    expect(isValidCalendarDate(d(2026, 0, 1))).toBe(false);
    expect(isValidCalendarDate(d(2026, 1, 0))).toBe(false);
    expect(isValidCalendarDate(d(2026, 1, 1.5))).toBe(false);
  });

  it('adds days across month, year and leap-day boundaries', () => {
    expect(addCalendarDays(d(2026, 12, 31), 1)).toEqual(d(2027, 1, 1));
    expect(addCalendarDays(d(2027, 1, 1), -1)).toEqual(d(2026, 12, 31));
    expect(addCalendarDays(d(2028, 2, 28), 1)).toEqual(d(2028, 2, 29));
    expect(addCalendarDays(d(2026, 2, 28), 1)).toEqual(d(2026, 3, 1));
    expect(addCalendarDays(d(2028, 3, 1), -1)).toEqual(d(2028, 2, 29));
  });

  it('compares dates', () => {
    expect(
      compareCalendarDates(d(2026, 1, 1), d(2025, 12, 31)),
    ).toBeGreaterThan(0);
    expect(compareCalendarDates(d(2026, 3, 9), d(2026, 3, 10))).toBeLessThan(0);
    expect(compareCalendarDates(d(2026, 3, 9), d(2026, 3, 9))).toBe(0);
  });

  it('knows the weekday', () => {
    expect(weekdayOf(d(2026, 12, 15))).toBe(2); // Tuesday
    expect(weekdayOf(d(2026, 11, 1))).toBe(0); // Sunday
  });
});

describe('formatting', () => {
  it('spells a date out for screen readers', () => {
    expect(formatLongDate(d(2026, 12, 15))).toBe('Tuesday, 15 December 2026');
    expect(formatLongDate(d(2028, 2, 29))).toBe('Tuesday, 29 February 2028');
  });

  it('names a month', () => {
    expect(formatMonthYear(2026, 1)).toBe('January 2026');
  });

  it('shortens a date for a chip, adding the year only when it differs', () => {
    expect(formatChipDate(d(2026, 12, 15), 2026)).toBe('Tue, 15 Dec');
    expect(formatChipDate(d(2025, 12, 31), 2026)).toBe('Wed, 31 Dec 2025');
  });
});

describe('monthGrid', () => {
  it('lays out a month Sunday-first in rows of 7', () => {
    // December 2026 starts on a Tuesday and has 31 days.
    const rows = monthGrid(2026, 12);
    expect(rows.every(row => row.length === 7)).toBe(true);
    expect(rows[0].slice(0, 2)).toEqual([null, null]);
    expect(rows[0][2]).toEqual(d(2026, 12, 1));
    const days = rows.flat().filter(c => c !== null);
    expect(days).toHaveLength(31);
    expect(days[30]).toEqual(d(2026, 12, 31));
  });

  it('handles a leap February and a month starting on Sunday', () => {
    expect(
      monthGrid(2028, 2)
        .flat()
        .filter(c => c !== null),
    ).toHaveLength(29);
    // November 2026 starts on a Sunday: no leading blanks.
    expect(monthGrid(2026, 11)[0][0]).toEqual(d(2026, 11, 1));
  });
});

describe('earliestEntryDate', () => {
  it('is the 1st of the month 12 months back', () => {
    expect(earliestEntryDate(NOW)).toEqual(d(2025, 12, 1));
    expect(earliestEntryDate('2026-01-15T06:00:00Z')).toEqual(d(2025, 1, 1));
    expect(earliestEntryDate('2026-03-31T06:00:00Z')).toEqual(d(2025, 3, 1));
  });

  it('follows the IST month, not the UTC one', () => {
    // 31 Dec 18:30 UTC is already 1 Jan in IST.
    expect(earliestEntryDate('2026-12-31T18:30:00Z')).toEqual(d(2026, 1, 1));
    expect(earliestEntryDate('2026-12-31T18:29:59Z')).toEqual(d(2025, 12, 1));
  });
});

describe('isChoosableEntryDate', () => {
  it('allows today, yesterday and back to the earliest date', () => {
    expect(isChoosableEntryDate(d(2026, 12, 27), NOW)).toBe(true);
    expect(isChoosableEntryDate(d(2026, 12, 26), NOW)).toBe(true);
    expect(isChoosableEntryDate(d(2025, 12, 1), NOW)).toBe(true);
  });

  it('refuses the future, the day before the limit and unreal dates', () => {
    expect(isChoosableEntryDate(d(2026, 12, 28), NOW)).toBe(false);
    expect(isChoosableEntryDate(d(2025, 11, 30), NOW)).toBe(false);
    expect(isChoosableEntryDate(d(2026, 2, 29), NOW)).toBe(false);
  });

  it('uses the IST day for "today" just after IST midnight', () => {
    // 00:15 IST on 1 Jan 2027 = 18:45 UTC on 31 Dec.
    const justAfterMidnight = '2026-12-31T18:45:00Z';
    expect(isChoosableEntryDate(d(2027, 1, 1), justAfterMidnight)).toBe(true);
    expect(isChoosableEntryDate(d(2027, 1, 2), justAfterMidnight)).toBe(false);
  });
});

describe('occurredAtForEntryDate', () => {
  it('keeps the real time for today', () => {
    expect(occurredAtForEntryDate(d(2026, 12, 27), NOW)).toBe(NOW);
  });

  it('stamps a past day at noon IST (06:30 UTC)', () => {
    expect(occurredAtForEntryDate(d(2026, 12, 26), NOW)).toBe(
      '2026-12-26T06:30:00.000Z',
    );
    expect(occurredAtForEntryDate(d(2025, 12, 1), NOW)).toBe(
      '2025-12-01T06:30:00.000Z',
    );
  });

  it('round-trips to the same IST day and month at month and year ends', () => {
    for (const day of [
      d(2026, 11, 30),
      d(2026, 12, 1),
      d(2026, 1, 31),
      d(2025, 12, 31),
    ]) {
      const iso = occurredAtForEntryDate(day, NOW);
      expect(toIstDate(iso)).toEqual(day);
    }
    expect(monthKeyOf(occurredAtForEntryDate(d(2026, 11, 30), NOW))).toBe(
      '2026-11',
    );
  });

  it('handles a leap day', () => {
    const now = '2028-03-01T06:00:00Z';
    const iso = occurredAtForEntryDate(d(2028, 2, 29), now);
    expect(iso).toBe('2028-02-29T06:30:00.000Z');
    expect(dayKeyOf(iso)).toBe('2028-02-29');
  });

  it('at 23:30 IST on 31 Dec, "today" is still 31 Dec and keeps the time', () => {
    const lateNight = '2026-12-31T18:00:00.000Z'; // 23:30 IST
    const iso = occurredAtForEntryDate(d(2026, 12, 31), lateNight);
    expect(iso).toBe(lateNight);
    expect(monthKeyOf(iso)).toBe('2026-12');
    // And yesterday is noon on the 30th, in the same month.
    expect(occurredAtForEntryDate(d(2026, 12, 30), lateNight)).toBe(
      '2026-12-30T06:30:00.000Z',
    );
  });

  it('just after IST midnight, yesterday lands in the previous month', () => {
    const now = '2026-11-30T18:45:00Z'; // 00:15 IST, 1 Dec
    const iso = occurredAtForEntryDate(d(2026, 11, 30), now);
    expect(monthKeyOf(iso)).toBe('2026-11');
  });

  it('throws for a day it cannot choose', () => {
    expect(() => occurredAtForEntryDate(d(2026, 12, 28), NOW)).toThrow(
      RangeError,
    );
    expect(() => occurredAtForEntryDate(d(2025, 11, 30), NOW)).toThrow(
      RangeError,
    );
    expect(() => occurredAtForEntryDate(d(2026, 2, 30), NOW)).toThrow(
      RangeError,
    );
  });
});

describe('entryOccurredAtProblem', () => {
  it('accepts now, the past within the limit, and a little clock skew', () => {
    expect(entryOccurredAtProblem(NOW, NOW)).toBeNull();
    expect(entryOccurredAtProblem('2026-12-26T06:30:00Z', NOW)).toBeNull();
    expect(entryOccurredAtProblem('2026-12-27T08:34:59Z', NOW)).toBeNull();
    expect(entryOccurredAtProblem('2026-12-27T08:35:00Z', NOW)).toBeNull();
  });

  it('rejects the future beyond the allowance', () => {
    expect(entryOccurredAtProblem('2026-12-27T08:35:01Z', NOW)).toBe('future');
    expect(entryOccurredAtProblem('2027-01-01T06:30:00Z', NOW)).toBe('future');
  });

  it('rejects anything before the earliest IST day', () => {
    // 1 Dec 2025 00:00 IST is the first allowed instant.
    expect(entryOccurredAtProblem('2025-11-30T18:30:00Z', NOW)).toBeNull();
    expect(entryOccurredAtProblem('2025-11-30T18:29:59Z', NOW)).toBe('too_old');
  });

  it('rejects text that is not a date', () => {
    expect(entryOccurredAtProblem('yesterday', NOW)).toBe('invalid');
    expect(entryOccurredAtProblem('', NOW)).toBe('invalid');
  });

  it('rejects dates that are not full ISO instants with a zone', () => {
    // Parseable, but zone-dependent or unsortable as stored strings.
    expect(entryOccurredAtProblem('Dec 1 2026', NOW)).toBe('invalid');
    expect(entryOccurredAtProblem('2026-12-01', NOW)).toBe('invalid');
    expect(entryOccurredAtProblem('2026-12-01T12:00:00', NOW)).toBe('invalid');
    expect(entryOccurredAtProblem('2026-12-01T12:00:00+05:30', NOW)).toBeNull();
    expect(entryOccurredAtProblem('2026-12-01T06:30Z', NOW)).toBeNull();
  });
});

describe('storedEntryOccurredAt', () => {
  it('normalises to UTC with milliseconds', () => {
    expect(storedEntryOccurredAt('2026-12-01T12:00:00+05:30', NOW)).toBe(
      '2026-12-01T06:30:00.000Z',
    );
    expect(storedEntryOccurredAt('2026-12-01T06:30Z', NOW)).toBe(
      '2026-12-01T06:30:00.000Z',
    );
  });

  it('caps a slightly-ahead instant at now, so it never crosses into next month', () => {
    const lastMinute = '2026-12-31T18:29:00.000Z'; // 23:59 IST, 31 Dec
    const ahead = '2026-12-31T18:33:00.000Z'; // 00:03 IST, 1 Jan (within skew)
    expect(entryOccurredAtProblem(ahead, lastMinute)).toBeNull();
    const stored = storedEntryOccurredAt(ahead, lastMinute);
    expect(stored).toBe(lastMinute);
    expect(monthKeyOf(stored)).toBe('2026-12');
  });
});
