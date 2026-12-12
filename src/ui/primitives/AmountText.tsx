import { formatInr, formatInrCompact } from '../../core/money';
import type { Paise } from '../../core/types';
import { Text, type TextProps } from './Text';

export interface AmountTextProps extends Omit<TextProps, 'children'> {
  paise: Paise;
  /** Privacy mode: masks the digits on screen and for screen readers. */
  hidden?: boolean;
  compact?: boolean;
}

const MASK = '₹ ••••';

/** The only way the UI shows money, so formatting and masking stay consistent. */
export function AmountText({
  paise,
  hidden = false,
  compact = false,
  tabular = true,
  ...rest
}: AmountTextProps) {
  const formatted = compact ? formatInrCompact(paise) : formatInr(paise);
  // Screen readers read "₹" inconsistently; say "rupees" explicitly.
  const spoken = `${formatted.replace('₹', '')} rupees`;

  return (
    <Text
      tabular={tabular}
      accessibilityLabel={hidden ? 'Amount hidden' : spoken}
      {...rest}
    >
      {hidden ? MASK : formatted}
    </Text>
  );
}
