import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeProvider';
import type { ColorTokens } from '../theme/tokens';
import { iconPaths, type IconName } from './iconPaths';

export type IconSize = 16 | 20 | 24 | 28;

export interface IconProps {
  name: IconName;
  size?: IconSize;
  /** A colour role, so icons follow the theme. */
  tone?: keyof ColorTokens;
  /**
   * Selected state (e.g. the active tab). One rule everywhere: the same
   * outline, drawn with a heavier stroke. Pair it with a colour change.
   */
  selected?: boolean;
  /**
   * Give a name only when the icon carries meaning on its own. Without one the
   * icon is decorative and hidden from screen readers (the adjacent text or
   * the button's own label already says what it is).
   */
  accessibilityLabel?: string;
  testID?: string;
}

// Lucide is designed at 2; selected icons step up so the weight change is
// visible even at 20pt.
const STROKE = 2;
const SELECTED_STROKE = 2.6;

/** Arth's only icon component: one family (Lucide), one stroke system. */
export function Icon({
  name,
  size = 24,
  tone = 'text',
  selected = false,
  accessibilityLabel,
  testID,
}: IconProps) {
  const { colors } = useAppTheme();
  const decorative = accessibilityLabel === undefined;

  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors[tone]}
      strokeWidth={selected ? SELECTED_STROKE : STROKE}
      strokeLinecap="round"
      strokeLinejoin="round"
      testID={testID}
      accessible={!decorative}
      accessibilityRole={decorative ? undefined : 'image'}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
    >
      {iconPaths[name].map(d => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}
