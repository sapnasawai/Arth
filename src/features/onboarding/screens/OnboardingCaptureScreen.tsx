import { View } from 'react-native';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Button, Screen, Text, useAppTheme } from '../../../ui';
import { useCaptureAccess } from '../../capture/hooks/useCaptureAccess';
import { useOnboarding } from '../OnboardingProvider';

interface OnboardingCaptureViewProps {
  granted: boolean;
  onSetUp: () => void;
  onFinish: () => void;
}

/**
 * Step 3 (Android only, optional): introduces automatic capture. The full
 * disclosure and the permission request stay on the existing CaptureSetup
 * screen (ADR 0006), so there is one place that explains it.
 */
export function OnboardingCaptureView({
  granted,
  onSetUp,
  onFinish,
}: OnboardingCaptureViewProps) {
  const { spacing } = useAppTheme();
  return (
    <Screen testID="onboarding-capture">
      <Text variant="title" accessibilityRole="header">
        {granted ? 'Automatic capture is on' : 'Log UPI payments automatically'}
      </Text>
      <Text tone="textMuted">
        {granted
          ? 'Your next UPI payment will appear on Home for you to confirm.'
          : "Arth can suggest a spend each time a UPI app shows a payment notification. Nothing counts until you confirm it, and it's processed on this phone only."}
      </Text>
      <View style={{ gap: spacing.sm }}>
        {granted ? null : (
          <Button
            label="Set up automatic capture"
            onPress={onSetUp}
            testID="onboarding-capture-set-up"
          />
        )}
        <Button
          label={granted ? 'Go to Home' : 'Maybe later'}
          variant={granted ? 'primary' : 'secondary'}
          onPress={onFinish}
          testID="onboarding-finish"
        />
      </View>
      {granted ? null : (
        <Text variant="caption" tone="textMuted">
          You can turn it on later in Settings → Automatic capture.
        </Text>
      )}
    </Screen>
  );
}

export function OnboardingCaptureScreen({
  navigation,
}: RootStackScreenProps<'OnboardingCapture'>) {
  // Re-checked when the user comes back from system settings.
  const { granted } = useCaptureAccess();
  const { finish } = useOnboarding();
  return (
    <OnboardingCaptureView
      granted={granted}
      onSetUp={() => navigation.navigate('CaptureSetup')}
      onFinish={() => finish()}
    />
  );
}
