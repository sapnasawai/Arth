import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { formatInr } from '../../../core/money';
import {
  leftForDisplay,
  overForDisplay,
  type TodayPocket,
} from '../../../core/todayPocket';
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
/** Text inside the fixed-size arc can't grow forever; the arc's label carries the full figures. */
const ARC_TEXT_MAX_SCALE = 1.6;

/** One line, shrunk to fit at large font sizes; the full amount stays in the accessibility label. */
const FIT_ONE_LINE = {
  numberOfLines: 1,
  adjustsFontSizeToFit: true,
  minimumFontScale: 0.5,
} as const;

/**
 * Home's signature: today's pocket. The arc drains as the user spends today
 * and refills at midnight (calculateTodayPocket, FINANCIAL_DOMAIN.md §4a).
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
        <Text variant="label" tone="negative" accessibilityRole="header">
          Monthly budget used up
        </Text>
        <Text
          variant="title"
          tone="negative"
          // A nested AmountText's own label is ignored inside a parent Text,
          // so the parent says the whole line (and never reads the mask).
          accessibilityLabel={
            pocket.overBy > 0
              ? `Over by ${hidden ? 'amount hidden' : formatInr(pocket.overBy)}`
              : 'Nothing left to spend'
          }
        >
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

  // Never overstate: "left" and the allowance round down to whole rupees,
  // "over" rounds up (FINANCIAL_DOMAIN §4a).
  const shown = leftForDisplay(pocket.left);
  const ofAllowance = leftForDisplay(pocket.allowance);
  const arcLabel = hidden
    ? 'Left to spend today, amount hidden'
    : `Left to spend today: ${formatInr(shown)} of ${formatInr(ofAllowance)}`;
  const overCaption = hidden
    ? 'Over today’s limit'
    : `${formatInr(overForDisplay(pocket.overToday))} over today’s limit`;

  return (
    <Card style={cardStyle} testID="pocket-card">
      <PocketArc
        fraction={pocket.fraction}
        hidden={hidden}
        accessibilityLabel={arcLabel}
        overLimitCaption={overCaption}
        size={arcSize}
        testID="pocket-arc"
      >
        <Text
          variant="label"
          tone="textMuted"
          style={styles.centred}
          maxFontSizeMultiplier={ARC_TEXT_MAX_SCALE}
        >
          Left today
        </Text>
        <AmountText
          paise={shown}
          hidden={hidden}
          variant="amount"
          style={styles.centred}
          maxFontSizeMultiplier={ARC_TEXT_MAX_SCALE}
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
          maxFontSizeMultiplier={ARC_TEXT_MAX_SCALE}
          accessibilityLabel={`of ${
            hidden ? 'amount hidden' : formatInr(ofAllowance)
          }`}
        >
          of{' '}
          <AmountText
            paise={ofAllowance}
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
  return (
    <Text
      variant="label"
      tone="highlight"
      style={styles.strong}
      accessibilityLabel={`You've spent ${
        hidden ? 'amount hidden' : formatInr(spent)
      } today`}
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
