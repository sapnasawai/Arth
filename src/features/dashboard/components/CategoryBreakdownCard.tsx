import { StyleSheet, View } from 'react-native';
import { sumPaise } from '../../../core/money';
import type { CategorySpend } from '../../../core/summaries';
import {
  AmountText,
  Card,
  ListRow,
  Monogram,
  SectionHeader,
  Text,
  useAppTheme,
} from '../../../ui';
import { categoryColor, categoryLabel } from '../../../ui/categoryMeta';

interface CategoryBreakdownCardProps {
  categories: CategorySpend[];
  hidden: boolean;
  /** Opens the analytics (monthly summary) screen. */
  onOpenDetails?: () => void;
}

export function CategoryBreakdownCard({
  categories,
  hidden,
  onOpenDetails,
}: CategoryBreakdownCardProps) {
  const { radii, spacing } = useAppTheme();
  const total = sumPaise(categories.map(c => c.amount));

  return (
    <Card style={{ gap: spacing.md }}>
      <SectionHeader
        title="Spending by category"
        actionLabel={onOpenDetails ? 'Details ›' : undefined}
        onAction={onOpenDetails}
        actionAccessibilityLabel="Open spending by category details"
      />
      {categories.length === 0 ? (
        <Text tone="textMuted">No spending yet this month.</Text>
      ) : (
        <>
          {/* Stacked bar: each segment's width is its share of the total. Decorative; rows carry the data. */}
          <View
            style={[styles.stack, { borderRadius: radii.pill }]}
            importantForAccessibility="no-hide-descendants"
            accessibilityElementsHidden
          >
            {categories.map(c => (
              <View
                key={c.categoryId}
                style={{
                  flex: c.amount,
                  backgroundColor: categoryColor(c.categoryId),
                }}
              />
            ))}
          </View>
          <View>
            {categories.map(c => {
              const percent = Math.round((c.amount / total) * 100);
              return (
                <ListRow
                  key={c.categoryId}
                  title={categoryLabel(c.categoryId)}
                  subtitle={`${percent}% of top categories`}
                  leading={
                    <Monogram
                      label={categoryLabel(c.categoryId)}
                      color={categoryColor(c.categoryId)}
                      size={32}
                    />
                  }
                  trailing={<AmountText paise={c.amount} hidden={hidden} />}
                />
              );
            })}
          </View>
        </>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  stack: { flexDirection: 'row', height: 10, overflow: 'hidden', gap: 2 },
});
