import { Pressable } from 'react-native';
import { Card, Text, useAppTheme } from '../../../ui';

interface CaptureReviewPromptProps {
  count: number;
  onPress: () => void;
}

/** Shown on Home when captured payments are waiting for the user to confirm. */
export function CaptureReviewPrompt({
  count,
  onPress,
}: CaptureReviewPromptProps) {
  const { spacing } = useAppTheme();
  const label =
    count === 1 ? '1 payment to review' : `${count} payments to review`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}. Not counted until you add them.`}
      testID="capture-review-prompt"
      style={({ pressed }) => pressed && { opacity: 0.7 }}
    >
      <Card style={{ gap: spacing.xs }}>
        <Text variant="heading">{label}</Text>
        <Text variant="caption" tone="textMuted">
          From your UPI apps. Not counted until you add them. Tap to review.
        </Text>
      </Card>
    </Pressable>
  );
}
