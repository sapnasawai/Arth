import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  compareCalendarDates,
  formatLongDate,
  formatMonthYear,
  isSameCalendarDate,
  monthGrid,
  type CalendarDate,
} from '../../core/dates';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

interface MonthCalendarProps {
  /** The chosen day, marked in the grid. */
  selected: CalendarDate;
  /** Today; outlined, and the last day that can be picked. */
  today: CalendarDate;
  /** The first day that can be picked. */
  minDate: CalendarDate;
  onSelect: (date: CalendarDate) => void;
  testID?: string;
}

// Visual only: every day button speaks its full weekday, so these are hidden
// from screen readers to avoid reading "S M T W T F S" before each month.
const WEEKDAY_INITIALS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

type MonthIndex = number;
const indexOf = (year: number, month: number): MonthIndex =>
  year * 12 + (month - 1);

/**
 * A plain month grid: previous/next month, days after `today` or before
 * `minDate` disabled, the selected day filled and today outlined. Each day is
 * a button labelled like "Tuesday, 15 December 2026". Hand-written rather than
 * a date-picker dependency (T8): it only needs days, not times or ranges.
 */
export function MonthCalendar({
  selected,
  today,
  minDate,
  onSelect,
  testID,
}: MonthCalendarProps) {
  const { colors, radii, spacing } = useAppTheme();
  const first = indexOf(minDate.year, minDate.month);
  const last = indexOf(today.year, today.month);
  // Open on the selected month, kept within the months that can be shown.
  const [shown, setShown] = useState<MonthIndex>(() =>
    Math.min(last, Math.max(first, indexOf(selected.year, selected.month))),
  );
  const year = Math.floor(shown / 12);
  const month = (shown % 12) + 1;
  const canGoBack = shown > first;
  const canGoForward = shown < last;

  return (
    <View
      testID={testID}
      style={[
        styles.container,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderRadius: radii.md,
          padding: spacing.sm,
          gap: spacing.xs,
        },
      ]}
    >
      <View style={styles.header}>
        <MonthArrow
          glyph="‹"
          label="Previous month"
          disabled={!canGoBack}
          onPress={() => setShown(shown - 1)}
          testID={testID ? `${testID}-previous` : undefined}
        />
        <Text
          variant="heading"
          accessibilityRole="header"
          accessibilityLiveRegion="polite"
          style={styles.title}
        >
          {formatMonthYear(year, month)}
        </Text>
        <MonthArrow
          glyph="›"
          label="Next month"
          disabled={!canGoForward}
          onPress={() => setShown(shown + 1)}
          testID={testID ? `${testID}-next` : undefined}
        />
      </View>

      <View
        style={styles.row}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {WEEKDAY_INITIALS.map((initial, i) => (
          <Text
            // Initials repeat (S, T), so the column index is the key.
            key={i}
            variant="caption"
            tone="textMuted"
            style={styles.weekday}
          >
            {initial}
          </Text>
        ))}
      </View>

      {monthGrid(year, month).map((week, w) => (
        <View key={w} style={styles.row}>
          {week.map((date, i) => {
            if (!date) {
              return <View key={`blank-${i}`} style={styles.cell} />;
            }
            const disabled =
              compareCalendarDates(date, today) > 0 ||
              compareCalendarDates(date, minDate) < 0;
            const isSelected = isSameCalendarDate(date, selected);
            const isToday = isSameCalendarDate(date, today);
            return (
              <Pressable
                key={date.day}
                onPress={() => onSelect(date)}
                disabled={disabled}
                accessibilityRole="button"
                // "today" is part of the name, not a hint: iOS users can turn hints off.
                accessibilityLabel={`${formatLongDate(date)}${
                  isToday ? ', today' : ''
                }`}
                accessibilityState={{ selected: isSelected, disabled }}
                testID={testID ? `${testID}-day-${date.day}` : undefined}
                style={[
                  styles.cell,
                  { borderRadius: radii.sm },
                  isToday && { borderColor: colors.accent },
                  isSelected && { backgroundColor: colors.accent },
                  disabled && styles.disabledDay,
                ]}
              >
                <Text
                  variant="body"
                  tone={isSelected ? 'onAccent' : 'text'}
                  numberOfLines={1}
                  style={styles.dayText}
                >
                  {date.day}
                </Text>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

function MonthArrow({
  glyph,
  label,
  disabled,
  onPress,
  testID,
}: {
  glyph: string;
  label: string;
  disabled: boolean;
  onPress: () => void;
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      hitSlop={4}
      testID={testID}
      style={[styles.arrow, disabled && styles.disabledArrow]}
    >
      <Text variant="title" tone="accent">
        {glyph}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center' },
  arrow: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  // Height grows with the text (large font sizes), never below a 44pt target.
  cell: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    margin: 1,
  },
  disabledDay: { opacity: 0.35 },
  disabledArrow: { opacity: 0.3 },
  dayText: { textAlign: 'center', alignSelf: 'stretch' },
});
