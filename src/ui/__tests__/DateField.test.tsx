/**
 * @format
 */

import { useState } from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { StyleSheet } from 'react-native';
import { DateField, ThemeProvider } from '..';
import type { CalendarDate } from '../../core/dates';
import { darkColors } from '../theme/tokens';

const TODAY: CalendarDate = { year: 2026, month: 12, day: 15 };
const MIN: CalendarDate = { year: 2025, month: 12, day: 1 };

async function render(
  initial: CalendarDate = TODAY,
  scheme: 'light' | 'dark' = 'light',
) {
  const onChange = jest.fn();
  function Harness() {
    const [value, setValue] = useState(initial);
    return (
      <DateField
        value={value}
        onChange={date => {
          onChange(date);
          setValue(date);
        }}
        today={TODAY}
        minDate={MIN}
        testID="date"
      />
    );
  }
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme={scheme}>
        <Harness />
      </ThemeProvider>,
    );
  });
  const node = (testID: string) =>
    r.root.find(
      n =>
        n.props.testID === testID &&
        n.props.onPress &&
        n.props.accessibilityRole !== undefined,
    );
  const has = (testID: string) =>
    r.root.findAll(n => n.props.testID === testID).length > 0;
  const press = (testID: string) =>
    ReactTestRenderer.act(async () => node(testID).props.onPress());
  const day = (label: string) =>
    r.root.find(n => n.props.accessibilityLabel === label && n.props.onPress);
  const title = () =>
    r.root.find(n => n.props.accessibilityRole === 'header' && n.props.children)
      .props.children;
  return { r, onChange, node, has, press, day, title };
}

describe('DateField', () => {
  it('starts on Today, with the calendar closed', async () => {
    const { node, has } = await render();
    expect(node('date-today').props.accessibilityState.selected).toBe(true);
    expect(node('date-yesterday').props.accessibilityState.selected).toBe(
      false,
    );
    const pick = node('date-pick');
    expect(pick.props.accessibilityLabel).toBe('Pick a date');
    // It opens the calendar, so it's a button that says so, not a radio.
    expect(pick.props.accessibilityRole).toBe('button');
    expect(pick.props.accessibilityState.expanded).toBe(false);
    expect(has('date-calendar')).toBe(false);
  });

  it('picks yesterday in one tap', async () => {
    const { press, onChange, node } = await render();
    await press('date-yesterday');
    expect(onChange).toHaveBeenCalledWith({ year: 2026, month: 12, day: 14 });
    expect(node('date-yesterday').props.accessibilityState.selected).toBe(true);
  });

  it('opens a calendar on the selected month, with full spoken day names', async () => {
    const { press, has, title, day, node } = await render();
    await press('date-pick');
    expect(has('date-calendar')).toBe(true);
    expect(node('date-pick').props.accessibilityState.expanded).toBe(true);
    expect(title()).toBe('December 2026');
    const fifteenth = day('Tuesday, 15 December 2026, today');
    expect(fifteenth.props.accessibilityRole).toBe('button');
    expect(fifteenth.props.accessibilityState).toEqual({
      selected: true,
      disabled: false,
    });
  });

  it('disables future days and the next-month arrow', async () => {
    const { press, day, node } = await render();
    await press('date-pick');
    expect(day('Wednesday, 16 December 2026').props.disabled).toBe(true);
    expect(node('date-calendar-next').props.disabled).toBe(true);
  });

  it('goes back a month, picks a day, shows it on the chip and closes', async () => {
    const { press, day, onChange, node, has, title } = await render();
    await press('date-pick');
    await press('date-calendar-previous');
    expect(title()).toBe('November 2026');
    await ReactTestRenderer.act(async () =>
      day('Monday, 30 November 2026').props.onPress(),
    );
    expect(onChange).toHaveBeenLastCalledWith({
      year: 2026,
      month: 11,
      day: 30,
    });
    expect(has('date-calendar')).toBe(false);
    const chip = node('date-pick');
    expect(chip.props.accessibilityState.selected).toBe(true);
    expect(chip.props.accessibilityLabel).toBe(
      'Monday, 30 November 2026. Pick another date',
    );
    expect(node('date-today').props.accessibilityState.selected).toBe(false);
  });

  it('stops at the earliest month', async () => {
    const { press, node, title, day } = await render({
      year: 2025,
      month: 12,
      day: 10,
    });
    await press('date-pick');
    expect(title()).toBe('December 2025');
    expect(node('date-calendar-previous').props.disabled).toBe(true);
    expect(day('Monday, 1 December 2025').props.disabled).toBe(false);
  });

  it('shows the year on the chip for a date in another year', async () => {
    const { r } = await render({ year: 2025, month: 12, day: 31 });
    expect(
      r.root.findAll(n => n.props.children === 'Wed, 31 Dec 2025').length,
    ).toBeGreaterThan(0);
  });

  it('marks the selected day with dark-mode tokens', async () => {
    const { press, day } = await render(TODAY, 'dark');
    await press('date-pick');
    const style = StyleSheet.flatten(
      day('Tuesday, 15 December 2026, today').props.style,
    );
    expect(style.backgroundColor).toBe(darkColors.accent);
  });
});
