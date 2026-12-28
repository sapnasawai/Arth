import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Button, Card, Screen, Text, useAppTheme } from '../../../ui';

interface WelcomeViewProps {
  onStart: () => void;
}

const PROMISES: { title: string; body: string }[] = [
  {
    title: 'Private to this phone',
    // Not "stored only on this phone": an iOS backup can hold a copy of the
    // encrypted file, though it can't be read without this phone's key.
    body: 'Everything you enter is encrypted and can only be read on this phone. Arth has no server.',
  },
  {
    title: 'No sign-up',
    // Neutral: app lock survives "Delete all data", so it may already be on.
    body: "No account, email or phone number needed. App lock in Settings uses your phone's own screen lock.",
  },
  {
    title: 'No bank logins',
    body: "Arth never asks for bank passwords, card numbers or OTPs. Don't enter them anywhere in the app.",
  },
];

/** First-run screen: what Arth does and the privacy promise. */
export function WelcomeView({ onStart }: WelcomeViewProps) {
  const { spacing } = useAppTheme();
  // The header is hidden here, so the top inset (status bar, notch) is ours.
  const insets = useSafeAreaInsets();
  return (
    <Screen
      testID="onboarding-welcome"
      contentContainerStyle={{
        paddingTop: spacing.xxl + insets.top,
        paddingBottom: spacing.xl + insets.bottom,
      }}
    >
      <Text variant="display" accessibilityRole="header">
        Welcome to Arth
      </Text>
      <Text>
        Know how much you can safely spend today. Log a spend in a few taps, set
        a monthly budget, and Arth works out your daily limit.
      </Text>
      <Card style={{ gap: spacing.md }}>
        {PROMISES.map(item => (
          // Not grouped into one stop: each title is a heading, so screen
          // reader users can jump between them.
          <View key={item.title} style={{ gap: spacing.xs }}>
            <Text variant="label" accessibilityRole="header">
              {item.title}
            </Text>
            <Text tone="textMuted">{item.body}</Text>
          </View>
        ))}
      </Card>
      <Text variant="caption" tone="textMuted">
        Setup takes about a minute: add an account, then optionally a budget.
      </Text>
      <Button label="Get started" onPress={onStart} testID="onboarding-start" />
    </Screen>
  );
}

export function WelcomeScreen({
  navigation,
}: RootStackScreenProps<'OnboardingWelcome'>) {
  return (
    <WelcomeView onStart={() => navigation.navigate('OnboardingAccount')} />
  );
}
