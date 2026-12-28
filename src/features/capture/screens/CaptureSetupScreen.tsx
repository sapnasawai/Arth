import { View } from 'react-native';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Button, Card, Screen, Text, useAppTheme } from '../../../ui';
import { openAccessSettings } from '../api/notificationCapture';
import { useCaptureAccess } from '../hooks/useCaptureAccess';

interface CaptureSetupViewProps {
  granted: boolean;
  onAllow: () => void;
  onClose: () => void;
}

const SECTIONS: { title: string; body: string }[] = [
  {
    title: 'What Arth reads',
    body: 'Only payment notifications from Google Pay, PhonePe, Paytm and BHIM. Chats, OTPs and every other app are ignored.',
  },
  {
    title: 'What Arth keeps',
    body: 'The amount, who you paid and the time. The notification text itself is never saved.',
  },
  {
    title: 'Where it goes',
    body: 'Nowhere. It is processed and stored, encrypted, on this phone only. Arth has no server.',
  },
  {
    title: 'You stay in control',
    body: 'Nothing counts until you confirm it. Turn this off any time from Settings → Automatic capture, or in Android settings.',
  },
];

/**
 * Prominent disclosure before notification access (ADR 0006 §6; Play User
 * Data policy). Access is only ever granted by the user in system settings.
 */
export function CaptureSetupView({
  granted,
  onAllow,
  onClose,
}: CaptureSetupViewProps) {
  const { spacing } = useAppTheme();

  if (granted) {
    return (
      <Screen testID="capture-setup-on">
        <Text variant="title" accessibilityRole="header">
          Automatic capture is on
        </Text>
        <Text tone="textMuted">
          Your next UPI payment will appear on Home for you to confirm. Nothing
          is added to your spending until you do.
        </Text>
        <Button label="Done" onPress={onClose} testID="capture-setup-done" />
      </Screen>
    );
  }

  return (
    <Screen testID="capture-setup">
      <Text variant="title" accessibilityRole="header">
        Log UPI payments automatically
      </Text>
      <Text tone="textMuted">
        When you pay with a UPI app, Arth can read that app's payment
        notification and suggest the spend for you to confirm.
      </Text>
      <Card style={{ gap: spacing.md }}>
        {SECTIONS.map(section => (
          // Not grouped: each title is its own heading, so screen-reader
          // users can jump between the sections.
          <View key={section.title} style={{ gap: spacing.xs }}>
            <Text variant="label" accessibilityRole="header">
              {section.title}
            </Text>
            <Text tone="textMuted">{section.body}</Text>
          </View>
        ))}
      </Card>
      <Text variant="caption" tone="textMuted">
        Android will warn that Arth can read all notifications. That is how
        Android describes this permission; Arth's code only looks at the four
        apps above.
      </Text>
      <View style={{ gap: spacing.sm }}>
        <Button
          label="Allow and open settings"
          onPress={onAllow}
          testID="capture-allow"
        />
        <Button
          label="Not now"
          variant="secondary"
          onPress={onClose}
          testID="capture-not-now"
        />
      </View>
    </Screen>
  );
}

export function CaptureSetupScreen({
  navigation,
}: RootStackScreenProps<'CaptureSetup'>) {
  // Re-checked when the user comes back from system settings.
  const { granted } = useCaptureAccess();
  return (
    <CaptureSetupView
      granted={granted}
      onAllow={() => openAccessSettings()}
      onClose={() => navigation.goBack()}
    />
  );
}
