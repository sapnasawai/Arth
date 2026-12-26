import {
  daysInMonth,
  daysRemainingInMonth,
  formatIstTime,
  formatShortDate,
  istHour,
  monthAbbr,
  monthKeyOf,
  recentMonthKeys,
  toIstDate,
} from '../dates';

describe('toIstDate / monthKeyOf', () => {
  it('uses the IST calendar day, not the UTC one', () => {
    // 18:29:59 UTC = 23:59:59 IST, still 30 Nov.
    expect(toIstDate('2026-11-30T18:29:59Z')).toEqual({
      year: 2026,
      month: 11,
      day: 30,
    });
    // 18:30 UTC = midnight IST, already 1 Dec.
    expect(toIstDate('2026-11-30T18:30:00Z')).toEqual({
      year: 2026,
      month: 12,
      day: 1,
    });
  });

  it('rolls over the year at IST midnight on 31 Dec', () => {
    expect(monthKeyOf('2026-12-31T18:29:59Z')).toBe('2026-12');
    expect(monthKeyOf('2026-12-31T18:30:00Z')).toBe('2027-01');
  });

  it('accepts instants written with an explicit offset', () => {
    expect(monthKeyOf('2026-11-01T00:00:00+05:30')).toBe('2026-11');
  });

  it('throws on an invalid date', () => {
    expect(() => toIstDate('not-a-date')).toThrow(RangeError);
  });
});

describe('daysInMonth', () => {
  it.each([
    [2026, 2, 28],
    [2028, 2, 29], // leap year
    [2100, 2, 28], // divisible by 100 but not 400: not a leap year
    [2000, 2, 29], // divisible by 400: leap year
    [2026, 4, 30],
    [2026, 12, 31],
  ])('%i-%i has %i days', (year, month, expected) => {
    expect(daysInMonth(year, month)).toBe(expected);
  });
});

describe('daysRemainingInMonth', () => {
  it('counts today', () => {
    expect(daysRemainingInMonth('2026-11-01T00:00:00+05:30')).toBe(30);
    expect(daysRemainingInMonth('2026-11-21T06:00:00Z')).toBe(10);
  });

  it('is 1 on the last day of the month', () => {
    expect(daysRemainingInMonth('2026-11-30T12:00:00Z')).toBe(1);
    expect(daysRemainingInMonth('2028-02-29T12:00:00Z')).toBe(1);
  });
});

describe('recentMonthKeys', () => {
  it('returns months oldest first, crossing a year boundary', () => {
    expect(recentMonthKeys('2026-02-10T00:00:00Z', 4)).toEqual([
      '2025-11',
      '2025-12',
      '2026-01',
      '2026-02',
    ]);
  });

  it('returns an empty list for a count of 0', () => {
    expect(recentMonthKeys('2026-02-10T00:00:00Z', 0)).toEqual([]);
  });
});

describe('istHour / monthAbbr / formatShortDate', () => {
  it('reads the hour in IST', () => {
    expect(istHour('2026-12-12T00:00:00Z')).toBe(5); // 05:30 IST
    expect(istHour('2026-12-12T18:29:00Z')).toBe(23);
    expect(istHour('2026-12-12T18:30:00Z')).toBe(0);
  });

  it('names months from a month key', () => {
    expect(monthAbbr('2026-01')).toBe('Jan');
    expect(monthAbbr('2026-12')).toBe('Dec');
    expect(() => monthAbbr('2026-13')).toThrow(RangeError);
  });

  it('formats the IST calendar date', () => {
    expect(formatShortDate('2026-12-11T18:30:00Z')).toBe('12 Dec');
    expect(formatShortDate('2026-01-05T06:00:00Z')).toBe('5 Jan');
  });
});

describe('formatIstTime', () => {
  it.each([
    ['2026-12-25T00:00:00Z', '5:30 am'],
    ['2026-12-25T06:30:00Z', '12:00 pm'], // IST noon
    ['2026-12-24T18:30:00Z', '12:00 am'], // IST midnight
    ['2026-12-25T07:55:00Z', '1:25 pm'],
    ['2026-12-25T18:29:00Z', '11:59 pm'],
  ])('%s → %s', (iso, expected) => {
    expect(formatIstTime(iso)).toBe(expected);
  });

  it('rejects an invalid instant', () => {
    expect(() => formatIstTime('later')).toThrow(RangeError);
  });
});
