import {
  Children,
  isValidElement,
  type ReactElement,
  type ReactNode,
} from 'react';
import { StyleSheet, View, type ViewProps } from 'react-native';
import { useAppTheme } from '../theme/ThemeProvider';
import { ICON_TILE_SIZE } from './IconTile';
import { ListGroupProvider } from './listGroupContext';
import { Text } from './Text';

type SeparatorInset = 'leading' | 'text';

/** A hairline between grouped rows, inset to where the row text starts. */
export function ListSeparator({
  inset = 'leading',
}: {
  inset?: SeparatorInset;
}) {
  const { colors, spacing } = useAppTheme();
  const left =
    inset === 'leading' ? spacing.lg + ICON_TILE_SIZE + spacing.md : spacing.lg;
  return (
    // The strip carries the surface colour, so a separator between two
    // grouped items (e.g. in a SectionList) doesn't show the page through.
    <View style={{ backgroundColor: colors.surface }}>
      <View
        style={{
          height: StyleSheet.hairlineWidth,
          marginLeft: left,
          backgroundColor: colors.separator,
        }}
      />
    </View>
  );
}

interface ListGroupItemProps extends ViewProps {
  /** Round the top corners: the first item of its group. */
  first?: boolean;
  /** Round the bottom corners: the last item of its group. */
  last?: boolean;
}

/**
 * One item of a grouped surface, for virtualised lists that render items one
 * at a time (SectionList). ListSection uses the same look for static lists.
 */
export function ListGroupItem({
  first = false,
  last = false,
  style,
  children,
  ...rest
}: ListGroupItemProps) {
  const { colors, radii } = useAppTheme();
  return (
    <ListGroupProvider value>
      <View
        style={[
          styles.item,
          { backgroundColor: colors.surface },
          first && {
            borderTopLeftRadius: radii.lg,
            borderTopRightRadius: radii.lg,
          },
          last && {
            borderBottomLeftRadius: radii.lg,
            borderBottomRightRadius: radii.lg,
          },
          style,
        ]}
        {...rest}
      >
        {children}
      </View>
    </ListGroupProvider>
  );
}

/** Custom (non-row) content in a ListSection, padded like a row. */
export function ListSectionItem({ style, ...rest }: ViewProps) {
  const { spacing } = useAppTheme();
  return (
    <View
      style={[
        { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
        style,
      ]}
      {...rest}
    />
  );
}

/** Rows that start with an icon or a custom leading element get the deeper inset. */
function insetAfter(child: ReactElement): SeparatorInset {
  const props = child.props as { icon?: unknown; leading?: unknown };
  return props.icon !== undefined || props.leading !== undefined
    ? 'leading'
    : 'text';
}

interface ListSectionProps {
  /** Sentence case, e.g. "Your data". Announced as a header. */
  title?: string;
  /** Explanatory text under the group. */
  footer?: string;
  footerTestID?: string;
  /**
   * Where separators start. By default each follows the row above: past its
   * icon if it has one, else at the text edge. Set it for custom children.
   */
  separatorInset?: SeparatorInset;
  children: ReactNode;
  testID?: string;
}

/**
 * A titled group of rows on one rounded surface, separated by inset
 * hairlines: the standard list and settings layout. Children are usually
 * ListRows; use ListSectionItem for anything else.
 */
export function ListSection({
  title,
  footer,
  footerTestID,
  separatorInset,
  children,
  testID,
}: ListSectionProps) {
  const { colors, radii, spacing } = useAppTheme();
  const items = Children.toArray(children).filter(isValidElement);
  return (
    <View style={{ gap: spacing.sm }} testID={testID}>
      {title ? (
        <Text
          variant="label"
          tone="textMuted"
          accessibilityRole="header"
          style={[styles.title, { paddingHorizontal: spacing.lg }]}
        >
          {title}
        </Text>
      ) : null}
      {items.length > 0 ? (
        <ListGroupProvider value>
          <View
            style={[
              styles.surface,
              {
                backgroundColor: colors.surface,
                borderColor: colors.separator,
                borderRadius: radii.lg,
              },
            ]}
          >
            {items.map((item, index) => (
              <View key={item.key ?? index}>
                {index > 0 ? (
                  <ListSeparator
                    inset={separatorInset ?? insetAfter(items[index - 1])}
                  />
                ) : null}
                {item}
              </View>
            ))}
          </View>
        </ListGroupProvider>
      ) : null}
      {footer ? (
        <Text
          variant="caption"
          tone="textMuted"
          testID={footerTestID}
          style={{ paddingHorizontal: spacing.lg }}
        >
          {footer}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  // Fills the row (see SectionHeader: Android can clip shrink-wrapped labels).
  title: { alignSelf: 'stretch' },
  surface: { borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  item: { overflow: 'hidden' },
});
