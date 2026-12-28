import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedProps,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { useAppTheme } from '../theme/ThemeProvider';
import { Text } from './Text';

/** The arc opens at the bottom: 270° from bottom-left, clockwise to bottom-right. */
export const ARC_SWEEP_DEGREES = 270;
const START_DEGREES = 135;

export interface ArcGeometry {
  /** Width and height of the square drawing area. */
  size: number;
  strokeWidth: number;
}

/**
 * SVG path for the filled part of the pocket arc. `fraction` is the share of
 * today's allowance still left: 1 draws the whole arc, 0 (or anything
 * invalid, negative or NaN) draws nothing, values above 1 are capped.
 * Runs on the UI thread during animation, hence the worklet directive.
 */
export function pocketArcPath(fraction: number, geometry: ArcGeometry): string {
  'worklet';
  const f = Number.isNaN(fraction) ? 0 : Math.min(1, Math.max(0, fraction));
  if (f === 0) {
    return '';
  }
  const { size, strokeWidth } = geometry;
  const centre = size / 2;
  // Inset by half the stroke so the line's outer edge touches the box.
  const radius = (size - strokeWidth) / 2;
  const sweep = ARC_SWEEP_DEGREES * f;
  // Helpers live inside the worklet so it carries everything it needs to the UI thread.
  const round = (value: number) => Math.round(value * 100) / 100;
  const toPoint = (degrees: number) => {
    const radians = (degrees * Math.PI) / 180;
    return `${round(centre + radius * Math.cos(radians))} ${round(
      centre + radius * Math.sin(radians),
    )}`;
  };
  const largeArc = sweep > 180 ? 1 : 0;
  return `M${toPoint(START_DEGREES)} A${round(radius)} ${round(
    radius,
  )} 0 ${largeArc} 1 ${toPoint(START_DEGREES + sweep)}`;
}

const AnimatedPath = Animated.createAnimatedComponent(Path);

interface PocketArcProps {
  /**
   * Share of today's allowance still left (remaining ÷ allowance). Negative
   * means today's spending went over the limit.
   */
  fraction: number;
  /** What the arc measures, for screen readers, e.g. "Left to spend today". */
  accessibilityLabel: string;
  /** Short line in the arc's opening, e.g. "left today". */
  caption?: string;
  /** Replaces the caption when over the limit, so the state is said in words, not only by an empty arc. */
  overLimitCaption?: string;
  size?: number;
  /**
   * Privacy mode: the share left would leak how much is left, so screen
   * readers get no percentage (the visible arc is already the only cue).
   */
  hidden?: boolean;
  /** The centre content, usually the remaining amount. */
  children?: ReactNode;
  testID?: string;
}

/**
 * "Today's pocket": an arc that drains as you spend today and refills at
 * midnight. The signature element of the Pocket direction.
 */
export function PocketArc({
  fraction,
  accessibilityLabel,
  caption,
  overLimitCaption = 'Over today’s limit',
  size = 240,
  hidden = false,
  children,
  testID,
}: PocketArcProps) {
  const { colors } = useAppTheme();
  const strokeWidth = Math.round(size / 14);
  const geometry = { size, strokeWidth };
  const overLimit = fraction < 0;
  const target = Number.isNaN(fraction)
    ? 0
    : Math.min(1, Math.max(0, fraction));

  const progress = useSharedValue(target);
  useEffect(() => {
    // Calm eased timing with no overshoot (no bounce near money). With Reduce
    // Motion on, ReduceMotion.System jumps straight to the new value.
    progress.value = withTiming(target, {
      duration: 450,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
  }, [progress, target]);

  const fillProps = useAnimatedProps(() => ({
    d: pocketArcPath(progress.value, geometry),
  }));

  const percent = Math.round(target * 100);
  const statusText = overLimit ? overLimitCaption : caption;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={
        overLimit
          ? { text: overLimitCaption }
          : hidden
          ? undefined
          : { min: 0, max: 100, now: percent, text: `${percent}% left` }
      }
      testID={testID}
      style={styles.container}
    >
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
          <Path
            d={pocketArcPath(1, geometry)}
            stroke={colors.track}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
          <AnimatedPath
            animatedProps={fillProps}
            stroke={colors.accent}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>
        <View
          style={[
            StyleSheet.absoluteFill,
            styles.centre,
            { padding: strokeWidth * 2 },
          ]}
        >
          {children}
        </View>
      </View>
      {statusText ? (
        <Text
          variant="label"
          tone={overLimit ? 'negative' : 'textMuted'}
          // Sits in the arc's opening; grows downward with larger text sizes.
          style={[styles.caption, { marginTop: -size * 0.14 }]}
          testID={testID ? `${testID}-caption` : undefined}
        >
          {statusText}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center' },
  centre: { alignItems: 'center', justifyContent: 'center' },
  caption: { textAlign: 'center' },
});
