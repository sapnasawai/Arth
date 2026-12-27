import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Text, useAppTheme } from '../../../ui';

interface NeedsAccountPromptProps {
  /** What the account is needed for, e.g. "Every spend and income". */
  subject: string;
  onAddAccount?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/**
 * Shown wherever money must be paid from or into an account but none exists
 * yet (Add spend, Review payments), instead of a form that can never save.
 */
export function NeedsAccountPrompt({
  subject,
  onAddAccount,
  style,
  testID = 'needs-account',
}: NeedsAccountPromptProps) {
  const { spacing } = useAppTheme();
  return (
    <View testID={testID} style={[styles.center, { gap: spacing.md }, style]}>
      <Text variant="heading" accessibilityRole="header">
        Add an account first
      </Text>
      <Text tone="textMuted" style={styles.centerText}>
        {subject} is paid from or into an account (bank, cash, wallet or card),
        so Arth can keep its balance right.
      </Text>
      {onAddAccount ? (
        <View style={styles.stretch}>
          <Button
            label="Add an account"
            onPress={onAddAccount}
            testID="add-account-first"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  centerText: { textAlign: 'center' },
  stretch: { alignSelf: 'stretch' },
});
