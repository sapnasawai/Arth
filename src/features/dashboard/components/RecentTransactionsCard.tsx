import { formatShortDate } from '../../../core/dates';
import { formatInr } from '../../../core/money';
import type { Transaction } from '../../../core/types';
import {
  AmountText,
  Card,
  ListRow,
  Monogram,
  SectionHeader,
  Text,
  useAppTheme,
} from '../../../ui';
import {
  categoryColor,
  categoryLabel,
  incomeColor,
} from '../../../ui/categoryMeta';

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  hidden: boolean;
  onSeeAll: () => void;
}

function describe(tx: Transaction) {
  if (tx.kind === 'income') {
    return {
      title: tx.source,
      subtitle: 'Income',
      color: incomeColor(),
      inflow: true,
    };
  }
  return {
    title: tx.merchant,
    subtitle: tx.kind === 'refund' ? 'Refund' : categoryLabel(tx.categoryId),
    color: categoryColor(tx.categoryId),
    inflow: tx.kind === 'refund',
  };
}

export function RecentTransactionsCard({
  transactions,
  hidden,
  onSeeAll,
}: RecentTransactionsCardProps) {
  const { spacing } = useAppTheme();
  return (
    <Card style={{ gap: spacing.sm }}>
      <SectionHeader
        title="Recent transactions"
        actionLabel="See all"
        onAction={onSeeAll}
      />
      {transactions.length === 0 ? (
        <Text tone="textMuted">No transactions yet.</Text>
      ) : (
        // Five rows inside a ScrollView: a plain map, not a virtualised list
        // (nesting one inside a ScrollView breaks virtualisation anyway).
        transactions.map(tx => {
          const { title, subtitle, color, inflow } = describe(tx);
          const date = formatShortDate(tx.occurredAt);
          const spoken = hidden
            ? 'amount hidden'
            : `${inflow ? 'received' : 'spent'} ${formatInr(tx.amount)}`;
          return (
            <ListRow
              key={tx.id}
              title={title}
              subtitle={`${subtitle} · ${date}`}
              accessibilityLabel={`${title}, ${subtitle}, ${date}, ${spoken}`}
              leading={<Monogram label={title} color={color} />}
              trailing={
                <AmountText
                  paise={inflow ? tx.amount : -tx.amount}
                  hidden={hidden}
                  tone={inflow ? 'positive' : 'text'}
                />
              }
            />
          );
        })
      )}
    </Card>
  );
}
