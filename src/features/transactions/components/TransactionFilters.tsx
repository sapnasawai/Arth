import { ScrollView, StyleSheet, View } from 'react-native';
import { monthAbbr, monthKeyOf } from '../../../core/dates';
import type {
  KindFilter,
  TransactionFilter,
} from '../../../core/transactionFilters';
import type { CategoryId, MonthKey } from '../../../core/types';
import { Chip, categoryColor, categoryLabel, useAppTheme } from '../../../ui';

interface TransactionFiltersProps {
  filter: TransactionFilter;
  onChange: (filter: TransactionFilter) => void;
  /** Newest first; from `filterableMonths`. */
  months: readonly MonthKey[];
  /** Categories offered under "Spends"; from `spendCategoriesIn`. */
  categories: readonly CategoryId[];
  nowIso: string;
}

const KINDS: { label: string; kind: KindFilter }[] = [
  { label: 'All', kind: { kind: 'all' } },
  { label: 'Spends', kind: { kind: 'spends', categoryId: null } },
  { label: 'Income', kind: { kind: 'income' } },
];

/** "Dec" for this year's months, "Dec 2025" for earlier years. */
function monthLabel(month: MonthKey, nowIso: string): string {
  const sameYear = month.slice(0, 4) === monthKeyOf(nowIso).slice(0, 4);
  return sameYear
    ? monthAbbr(month)
    : `${monthAbbr(month)} ${month.slice(0, 4)}`;
}

/** Chip rows for kind, month and (for spends) category. Purely presentational. */
export function TransactionFilters({
  filter,
  onChange,
  months,
  categories,
  nowIso,
}: TransactionFiltersProps) {
  const { spacing } = useAppTheme();
  const rowStyle = [styles.row, { gap: spacing.sm }];
  const scrollPadding = { paddingHorizontal: spacing.lg, gap: spacing.sm };
  const kind = filter.kind;
  const setKind = (next: KindFilter) => onChange({ ...filter, kind: next });
  const setMonth = (month: MonthKey | null) => onChange({ ...filter, month });

  return (
    <View style={{ gap: spacing.sm }} testID="transaction-filters">
      <View
        style={[rowStyle, { paddingHorizontal: spacing.lg }]}
        accessibilityRole="radiogroup"
        accessibilityLabel="Show"
      >
        {KINDS.map(option => (
          <Chip
            key={option.label}
            label={option.label}
            selected={kind.kind === option.kind.kind}
            onPress={() => {
              // Re-tapping Spends keeps the chosen category.
              if (kind.kind !== option.kind.kind) {
                setKind(option.kind);
              }
            }}
          />
        ))}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={scrollPadding}
        accessibilityRole="radiogroup"
        accessibilityLabel="Month"
      >
        <Chip
          label="All time"
          selected={filter.month === null}
          onPress={() => setMonth(null)}
        />
        {months.map(month => (
          <Chip
            key={month}
            label={monthLabel(month, nowIso)}
            selected={filter.month === month}
            onPress={() => setMonth(month)}
          />
        ))}
      </ScrollView>

      {kind.kind === 'spends' && categories.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={scrollPadding}
          accessibilityRole="radiogroup"
          accessibilityLabel="Category"
        >
          <Chip
            label="All categories"
            selected={kind.categoryId === null}
            onPress={() => setKind({ kind: 'spends', categoryId: null })}
          />
          {categories.map(id => (
            <Chip
              key={id}
              label={categoryLabel(id)}
              dotColor={categoryColor(id)}
              selected={kind.categoryId === id}
              onPress={() => setKind({ kind: 'spends', categoryId: id })}
            />
          ))}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap' },
});
