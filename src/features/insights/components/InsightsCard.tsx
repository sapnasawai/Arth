import { Pressable, View } from 'react-native';
import type { Insight } from '../../../core/insights';
import { Card, Text, useAppTheme } from '../../../ui';
import { insightText } from '../insightText';

interface InsightsCardProps {
  insights: Insight[];
  hidden: boolean;
  onOpenSummary: () => void;
}

/** Up to three rule-based observations about this month, plus the summary link. */
export function InsightsCard({
  insights,
  hidden,
  onOpenSummary,
}: InsightsCardProps) {
  const { spacing } = useAppTheme();
  return (
    <Card style={{ gap: spacing.sm }} testID="insights-card">
      <Text variant="heading">This month</Text>
      {insights.length === 0 ? (
        <Text tone="textMuted">
          Log a few more spends and Arth will point out patterns here.
        </Text>
      ) : (
        insights.map(insight => (
          <View key={insight.kind} accessible>
            <Text>• {insightText(insight, hidden)}</Text>
          </View>
        ))
      )}
      <Text variant="caption" tone="textMuted">
        Based on what you've logged.
      </Text>
      <Pressable
        onPress={onOpenSummary}
        accessibilityRole="button"
        accessibilityLabel="Open monthly summary"
        hitSlop={8}
        testID="open-summary"
      >
        <Text variant="label" tone="accent">
          Monthly summary ›
        </Text>
      </Pressable>
    </Card>
  );
}
