import type { Transaction } from '../../../core/types';
import { Card, SectionHeader, Text, useAppTheme } from '../../../ui';
import { TransactionRow } from '../../transactions/components/TransactionRow';

interface RecentTransactionsCardProps {
  transactions: Transaction[];
  hidden: boolean;
  onSeeAll: () => void;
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
        <Text tone="textMuted" testID="recent-empty">
          No transactions yet. Log your first spend with “+ Add” at the top.
        </Text>
      ) : (
        // Five rows inside a ScrollView: a plain map, not a virtualised list
        // (nesting one inside a ScrollView breaks virtualisation anyway).
        transactions.map(tx => (
          <TransactionRow key={tx.id} transaction={tx} hidden={hidden} />
        ))
      )}
    </Card>
  );
}
