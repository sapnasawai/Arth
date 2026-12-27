import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { formatInr } from '../../../core/money';
import type { TodayPocket } from '../../../core/todayPocket';
import type { Paise } from '../../../core/types';
import {
  AmountText,
  Button,
  Card,
  PocketArc,
  Text,
  useAppTheme,
} from '../../../ui';

interface PocketCardProps {
  pocket: TodayPocket;
  hidden: boolean;
  onSetBudget: () => void;
}

const MAX_ARC = 240;

/** One line, shrunk to fit at large font sizes; the full amount stays in the accessibility label. */
const FIT_ONE_LINE = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.5,
} as const;

/**
 * Home's signature: today's pocket. The arc drains as the user spends today
 * and refills at midnight (calculateTodayPocket, FINANCIAL_DOMAIN.md §5).
 */
export function PocketCard({ pocket, hidden, onSetBudget }: PocketCardProps) {
  const { radii, spacing } = useAppTheme();
  const { width } = useWindowDimensions();
  // Fits narrow phones: screen padding and card padding on both sides.
  const arcSize = Math.min(MAX_ARC, width - 2 * (spacing.lg + spacing.xl));
  const cardStyle = [
    styles.card,
    { borderRadius: radii.xl, gap: spacing.xs, padding: spacing.xl },
  ];

  if (pocket.status === 'no_budget') {
    return (
      <Card style={[cardStyle, styles.start]} testID="pocket-no-budget">
        <Text variant="heading" accessibilityRole="header">
          Today's pocket
        </Text>
        <Text tone="textMuted" style={{ marginBottom: spacing.md }}>
          Set a monthly budget to see what's safe to spend today
        </Text>
        <SpentToday spent={pocket.spentToday} hidden={hidden} hideWhenZero />
        <View style={styles.fill}>
          <Button
            label="Set monthly budget"
            onPress={onSetBudget}
            testID="allowance-set-budget"
          />
        </View>
      </Card>
    );
  }

  if (pocket.status === 'month_used_up') {
    return (
      <Card style={[cardStyle, styles.start]} testID="pocket-used-up">
        <Text variant="label" tone="negative">
          Monthly budget used up
        </Text>
        <Text variant="title" tone="negative">
          {pocket.overBy > 0 ? 'Over by ' : 'Nothing left to spend'}
          {pocket.overBy > 0 ? (
            <AmountText
              paise={pocket.overBy}
              hidden={hidden}
              variant="title"
              tone="negative"
            />
          ) : null}
        </Text>
        <SpentToday spent={pocket.spentToday} hidden={hidden} />
        <Text variant="caption" tone="textMuted">
          Your pocket refills when the new month starts
        </Text>
      </Card>
    );
  }

  const shown = Math.max(0, pocket.left);
  const arcLabel = hidden
    ? 'Left to spend today, amount hidden'
    : `Left to spend today: ${formatInr(shown)} of ${formatInr(
        pocket.allowance,
      )}`;
  const overCaption = hidden
    ? 'Over today’s limit'
    : `${formatInr(pocket.overToday)} over today’s limit`;

  return (
    <Card style={cardStyle} testID="pocket-card">
      <PocketArc
        fraction={pocket.fraction}
        accessibilityLabel={arcLabel}
        overLimitCaption={overCaption}
        size={arcSize}
        testID="pocket-arc"
      >
        <Text variant="label" tone="textMuted" style={styles.centred}>
          Left today
        </Text>
        <AmountText
          paise={shown}
          hidden={hidden}
          variant="amount"
          style={styles.centred}
          {...FIT_ONE_LINE}
          testID="allowance-amount"
        />
        <Text
          variant="label"
          tone="textMuted"
          style={styles.centred}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          of{' '}
          <AmountText
            paise={pocket.allowance}
            hidden={hidden}
            variant="label"
            tone="textMuted"
          />
        </Text>
      </PocketArc>
      <SpentToday spent={pocket.spentToday} hidden={hidden} />
      <Text variant="caption" tone="textMuted" style={styles.centred}>
        Refills at midnight
      </Text>
    </Card>
  );
}

/** The marigold line under the arc: what today's spending (net of refunds) came to. */
function SpentToday({
  spent,
  hidden,
  hideWhenZero = false,
}: {
  spent: Paise;
  hidden: boolean;
  hideWhenZero?: boolean;
}) {
  if (spent === 0) {
    return hideWhenZero ? null : (
      <Text variant="label" tone="highlight" style={styles.strong}>
        Nothing spent yet today
      </Text>
    );
  }
  if (spent < 0) {
    // Refunds today came to more than today's spending.
    return (
      <Text variant="label" tone="highlight" style={styles.strong}>
        <AmountText
          paise={-spent}
          hidden={hidden}
          variant="label"
          tone="highlight"
        />{' '}
        back in refunds today
      </Text>
    );
  }
  return (
    <Text
      variant="label"
      tone="highlight"
      style={styles.strong}
      testID="spent-today"
    >
      You've spent{' '}
      <AmountText
        paise={spent}
        hidden={hidden}
        variant="label"
        tone="highlight"
      />{' '}
      today
    </Text>
  );
}

const styles = StyleSheet.create({
  card: { alignItems: 'center' },
  start: { alignItems: 'flex-start' },
  fill: { alignSelf: 'stretch' },
  centred: { textAlign: 'center' },
  strong: { fontWeight: '600', textAlign: 'center' },
});
