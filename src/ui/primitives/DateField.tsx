import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  addCalendarDays,
  formatChipDate,
  formatLongDate,
  isSameCalendarDate,
  type CalendarDate,
} from '../../core/dates';
import { useAppTheme } from '../theme/ThemeProvider';
import { Chip } from './Chip';
import { MonthCalendar } from './MonthCalendar';
import { Text } from './Text';

interface DateFieldProps {
  /** The chosen IST day. */
  value: CalendarDate;
  onChange: (date: CalendarDate) => void;
  /** Today in IST; nothing after it can be picked. */
  today: CalendarDate;
  /** The first day that can be picked. */
  minDate: CalendarDate;
  /** Visible label above the chips. */
  label?: string;
  /** Chips get `${testID}-today`, `-yesterday`, `-pick`; the calendar `-calendar`. */
  testID?: string;
}

/**
 * Choose a day: one tap for Today or Yesterday (the common cases), or "Pick a
 * date" to open a month calendar inline. Inline rather than a modal, so it
 * scrolls with the form and needs no extra safe-area handling.
 */
export function DateField({
  value,
  onChange,
  today,
  minDate,
  label = 'Date',
  testID,
}: DateFieldProps) {
  const { spacing } = useAppTheme();
  const [open, setOpen] = useState(false);
  const yesterday = addCalendarDays(today, -1);
  const isToday = isSameCalendarDate(value, today);
  const isYesterday = isSameCalendarDate(value, yesterday);
  const isOther = !isToday && !isYesterday;
  const id = (suffix: string) => (testID ? `${testID}-${suffix}` : undefined);

  function choose(date: CalendarDate) {
    onChange(date);
    setOpen(false);
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <Text variant="label" tone="textMuted">
        {label}
      </Text>
      <View
        style={[styles.wrap, { gap: spacing.sm }]}
        accessibilityRole="radiogroup"
        accessibilityLabel={label}
      >
        <Chip
          label="Today"
          selected={isToday}
          onPress={() => choose(today)}
          testID={id('today')}
        />
        <Chip
          label="Yesterday"
          selected={isYesterday}
          onPress={() => choose(yesterday)}
          testID={id('yesterday')}
        />
        <Chip
          // Once another day is chosen, this chip shows it and reopens the
          // calendar to change it.
          label={isOther ? formatChipDate(value, today.year) : 'Pick a date'}
          accessibilityLabel={
            isOther
              ? `${formatLongDate(value)}. Pick another date`
              : 'Pick a date'
          }
          selected={isOther}
          // Opens the calendar rather than choosing a day itself: a button
          // that says whether the calendar is showing.
          expanded={open}
          onPress={() => setOpen(!open)}
          testID={id('pick')}
        />
      </View>
      {open ? (
        <MonthCalendar
          selected={value}
          today={today}
          minDate={minDate}
          onSelect={choose}
          testID={id('calendar')}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
});
