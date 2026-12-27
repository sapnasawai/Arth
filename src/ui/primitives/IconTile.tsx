import { StyleSheet, View } from 'react-native';
import { Icon } from '../icons/Icon';
import type { IconName } from '../icons/iconPaths';
import { useAppTheme } from '../theme/ThemeProvider';

/**
 * `accent`: the default jade tile. `neutral`: quiet, for things that aren't
 * money in or out (e.g. a transfer). `negative`: a destructive action.
 */
export type IconTileTone = 'accent' | 'neutral' | 'negative';

/** The tile's edge; exported so list separators can inset past it. */
export const ICON_TILE_SIZE = 36;

interface IconTileProps {
  name: IconName;
  tone?: IconTileTone;
}

/**
 * A rounded square holding one icon: the visual anchor at the start of a list
 * row. Decorative — the row's text says what it is.
 */
export function IconTile({ name, tone = 'accent' }: IconTileProps) {
  const { colors } = useAppTheme();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.tile,
        {
          backgroundColor:
            tone === 'accent' ? colors.accentMuted : colors.surfaceMuted,
        },
      ]}
    >
      <Icon
        name={name}
        size={20}
        tone={
          tone === 'accent'
            ? 'accent'
            : tone === 'negative'
            ? 'negative'
            : 'textMuted'
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    width: ICON_TILE_SIZE,
    height: ICON_TILE_SIZE,
    // A third of the edge: soft, but still reads as a square beside round
    // switches and pills.
    borderRadius: ICON_TILE_SIZE / 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
