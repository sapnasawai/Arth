import { StyleSheet, View } from 'react-native';
import { Text } from './Text';

interface MonogramProps {
  label: string;
  /** Background colour, chosen by the caller (e.g. per category); must contrast with white text. */
  color: string;
  size?: number;
}

/**
 * A coloured circle with an initial — stands in for icons until an icon set
 * (which needs react-native-svg) is added. Decorative, so hidden from screen readers.
 */
export function Monogram({ label, color, size = 36 }: MonogramProps) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.circle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
      ]}
    >
      <Text variant="label" style={styles.initial}>
        {label.trim().charAt(0).toUpperCase()}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  circle: { alignItems: 'center', justifyContent: 'center' },
  initial: { color: '#FFFFFF' },
});
