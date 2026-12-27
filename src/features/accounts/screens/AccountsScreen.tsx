import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { formatInr } from '../../../core/money';
import type { AccountWithUsage } from '../../../data/repositories/accountRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import { Button, Card, Screen, Text, useAppTheme } from '../../../ui';
import { BALANCE_LABEL, KIND_LABEL } from '../accountKinds';
import { accountRepository } from '../accountsService';

interface AccountsViewProps {
  accounts: AccountWithUsage[];
  onAdd: () => void;
  onEdit: (accountId: string) => void;
  /** Move money between two accounts (needs at least two). */
  onMoveMoney?: () => void;
}

const inr = (paise: number) =>
  formatInr(paise, { showPaise: paise % 100 !== 0 });

/** A card that's owed money (overpaid): not shown in the "owed" style. */
const inCredit = (a: AccountWithUsage) =>
  a.kind === 'credit_card' && a.balance < 0;
const owes = (a: AccountWithUsage) => a.kind === 'credit_card' && a.balance > 0;

export function AccountsView({
  accounts,
  onAdd,
  onEdit,
  onMoveMoney,
}: AccountsViewProps) {
  const { spacing } = useAppTheme();
  return (
    <Screen testID="accounts">
      <Text tone="textMuted">
        Balances are what you enter here, updated by the spends, income and
        transfers you log. Arth doesn't connect to your bank.
      </Text>
      {onMoveMoney && accounts.length >= 2 ? (
        <Button
          label="Move money"
          variant="secondary"
          onPress={onMoveMoney}
          accessibilityLabel="Move money between your accounts"
          testID="move-money"
        />
      ) : null}
      {accounts.map(account => (
        <Pressable
          key={account.id}
          onPress={() => onEdit(account.id)}
          accessibilityRole="button"
          accessibilityLabel={`${account.name}, ${KIND_LABEL[account.kind]}, ${
            inCredit(account)
              ? `in credit ${inr(-account.balance)}`
              : `${BALANCE_LABEL[account.kind]} ${inr(account.balance)}`
          }. Edit`}
          testID={`account-${account.id}`}
        >
          <Card style={{ gap: spacing.xs }}>
            <View style={styles.row}>
              <Text variant="heading" style={styles.flex} numberOfLines={1}>
                {account.name}
              </Text>
              <Text tabular tone={owes(account) ? 'negative' : 'text'}>
                {inr(inCredit(account) ? -account.balance : account.balance)}
              </Text>
            </View>
            <Text variant="caption" tone="textMuted">
              {KIND_LABEL[account.kind]} ·{' '}
              {inCredit(account)
                ? 'in credit'
                : BALANCE_LABEL[account.kind].toLowerCase()}
            </Text>
          </Card>
        </Pressable>
      ))}
      <Button label="Add an account" onPress={onAdd} testID="add-account" />
    </Screen>
  );
}

export function AccountsScreen({
  navigation,
}: RootStackScreenProps<'Accounts'>) {
  const { colors } = useAppTheme();
  const [accounts, setAccounts] = useState<AccountWithUsage[] | null>(null);
  const [failed, setFailed] = useState(false);
  useFocusEffect(
    useCallback(() => {
      accountRepository
        .listAccounts()
        .then(list => {
          setAccounts(list);
          setFailed(false);
        })
        .catch(() => setFailed(true));
    }, []),
  );
  if (!accounts) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {failed ? (
          <Text variant="heading">Couldn't load your accounts</Text>
        ) : (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel="Loading accounts"
          />
        )}
      </View>
    );
  }
  return (
    <AccountsView
      accounts={accounts}
      onAdd={() => navigation.navigate('EditAccount', {})}
      onEdit={accountId => navigation.navigate('EditAccount', { accountId })}
      onMoveMoney={() => navigation.navigate('Transfer')}
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  flex: { flex: 1 },
});
