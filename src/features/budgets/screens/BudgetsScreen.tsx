import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { BudgetStatus, CategoryBudgetRow } from '../../../core/budgets';
import { formatInr } from '../../../core/money';
import type { CategoryId } from '../../../core/types';
import { getAppDatabase } from '../../../data/db/appDatabase';
import {
  createBudgetRepository,
  type BudgetRepository,
} from '../../../data/repositories/budgetRepository';
import type { MainTabScreenProps } from '../../../navigation/types';
import {
  Button,
  Card,
  ListRow,
  ListSection,
  ProgressBar,
  Screen,
  Text,
  categoryIcon,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import {
  buildBudgetsModel,
  type BudgetsModel,
} from '../model/buildBudgetsModel';

export const budgetRepository = createBudgetRepository(getAppDatabase);
const systemNow = () => new Date().toISOString();

const inr = (paise: number) =>
  formatInr(paise, { showPaise: paise % 100 !== 0 });

/** Net spend; when refunds outweigh spending, say so instead of "-₹X spent". */
const spentText = (spent: number) =>
  spent < 0 ? `${inr(-spent)} refunded` : `${inr(spent)} spent`;

function statusText(row: { remaining: number | null }): string {
  if (row.remaining === null) {
    return 'No limit';
  }
  return row.remaining < 0
    ? `${inr(-row.remaining)} over`
    : `${inr(row.remaining)} left`;
}

function billsSummary(bills: BudgetsModel['bills']): string {
  if (bills.total === 0) {
    return 'Add rent, EMIs and subscriptions so safe-to-spend allows for them';
  }
  if (bills.unpaid === 0) {
    return 'All paid this month';
  }
  const overdue = bills.overdue > 0 ? ` · ${bills.overdue} past due date` : '';
  return `${bills.unpaid} of ${bills.total} not marked paid${overdue}`;
}

function toneFor(status: BudgetStatus): 'accent' | 'warning' | 'negative' {
  return status === 'over'
    ? 'negative'
    : status === 'near'
    ? 'warning'
    : 'accent';
}

interface BudgetsViewProps {
  model: BudgetsModel;
  onEditMonthly: () => void;
  onEditCategory: (categoryId: CategoryId) => void;
  onOpenBills?: () => void;
}

function CategoryRow({
  row,
  onPress,
}: {
  row: CategoryBudgetRow;
  onPress: () => void;
}) {
  const label = categoryLabel(row.categoryId);
  const bills = row.billsDue > 0 ? ` + ${inr(row.billsDue)} due` : '';
  const amounts =
    row.limit === null
      ? `${spentText(row.spent)}${bills}`
      : `${inr(Math.max(row.spent, 0) + row.billsDue)} of ${inr(row.limit)}${
          row.billsDue > 0 ? ' incl. bills due' : ''
        }`;
  return (
    <ListRow
      icon={categoryIcon(row.categoryId)}
      title={label}
      subtitle={amounts}
      wrap
      onPress={onPress}
      accessibilityLabel={`${label}: ${amounts}, ${statusText(row)}. ${
        row.limit === null ? 'Set a limit' : 'Change limit'
      }`}
      testID={`budget-row-${row.categoryId}`}
      trailing={
        // Over is said in words ("₹200 over"), not by colour alone.
        <Text
          variant="label"
          tabular
          tone={
            row.status === 'over'
              ? 'negative'
              : row.limit === null
              ? 'accent'
              : 'textMuted'
          }
          style={styles.status}
        >
          {row.limit === null ? 'Set a limit' : statusText(row)}
        </Text>
      }
    >
      {row.fraction !== null ? (
        <ProgressBar
          value={row.fraction}
          tone={toneFor(row.status)}
          accessibilityLabel={`${Math.round(
            row.fraction * 100,
          )}% of ${label} limit used`}
        />
      ) : null}
    </ListRow>
  );
}

export function BudgetsView({
  model,
  onEditMonthly,
  onEditCategory,
  onOpenBills,
}: BudgetsViewProps) {
  const { spacing } = useAppTheme();
  const { overall } = model;
  return (
    <Screen testID="budgets">
      {overall === null ? (
        <Card style={{ gap: spacing.md }} testID="budget-empty">
          <Text variant="heading">Set a monthly budget</Text>
          <Text tone="textMuted">
            Arth uses it to work out how much is safe to spend each day, after
            your bills. You can change it any time.
          </Text>
          <Button
            label="Set monthly budget"
            onPress={onEditMonthly}
            testID="set-monthly-budget"
          />
        </Card>
      ) : (
        <Card style={{ gap: spacing.sm }} testID="budget-overall">
          <View style={styles.rowHeader}>
            <Text variant="label" tone="textMuted" style={styles.flex}>
              Monthly budget
            </Text>
            <Pressable
              onPress={onEditMonthly}
              accessibilityRole="button"
              accessibilityLabel="Change monthly budget"
              hitSlop={8}
              testID="edit-monthly-budget"
            >
              <Text variant="label" tone="accent">
                Change
              </Text>
            </Pressable>
          </View>
          <Text variant="title" tabular>
            {inr(overall.limit ?? 0)}
          </Text>
          <ProgressBar
            value={overall.fraction ?? 0}
            tone={toneFor(overall.status)}
            accessibilityLabel={`${Math.round(
              (overall.fraction ?? 0) * 100,
            )}% of monthly budget used, including bills still due`}
          />
          <Text variant="caption" tone="textMuted">
            {spentText(model.spentThisMonth)}
            {model.upcomingBillsTotal > 0
              ? ` · ${inr(model.upcomingBillsTotal)} in bills still due`
              : ''}
          </Text>
          <Text
            tone={overall.status === 'over' ? 'negative' : 'text'}
            variant="label"
          >
            {statusText(overall)} after bills · based on what you've logged
          </Text>
        </Card>
      )}

      {model.limitsExceedBudget ? (
        <Text variant="caption" tone="warning" testID="limits-exceed">
          Your category limits add up to more than your monthly budget.
        </Text>
      ) : null}

      {onOpenBills ? (
        <ListSection>
          <ListRow
            icon="receipt"
            title="Bills"
            subtitle={
              model.bills.overdue > 0 ? undefined : billsSummary(model.bills)
            }
            wrap
            chevron
            onPress={onOpenBills}
            accessibilityLabel={`Bills: ${billsSummary(
              model.bills,
            )}. Manage bills`}
            testID="open-bills"
          >
            {model.bills.overdue > 0 ? (
              <Text variant="caption" tone="negative">
                {billsSummary(model.bills)}
              </Text>
            ) : null}
          </ListRow>
        </ListSection>
      ) : null}

      <ListSection title="Categories">
        {model.categories.map(row => (
          <CategoryRow
            key={row.categoryId}
            row={row}
            onPress={() => onEditCategory(row.categoryId)}
          />
        ))}
      </ListSection>
    </Screen>
  );
}

interface BudgetsScreenDeps {
  repository?: BudgetRepository;
  getNow?: () => string;
}

export function BudgetsScreen({
  navigation,
  repository = budgetRepository,
  getNow = systemNow,
}: MainTabScreenProps<'Budgets'> & BudgetsScreenDeps) {
  const { colors } = useAppTheme();
  const [model, setModel] = useState<BudgetsModel | null>(null);
  const [failed, setFailed] = useState(false);

  // Reload on every focus: budgets change in the edit modal, spends elsewhere.
  useFocusEffect(
    useCallback(() => {
      repository
        .getBudgetData()
        .then(data => {
          setModel(buildBudgetsModel(data, getNow()));
          setFailed(false);
        })
        .catch(() => setFailed(true));
    }, [repository, getNow]),
  );

  if (!model) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {failed ? (
          <Text variant="heading">Couldn't load your budgets</Text>
        ) : (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel="Loading budgets"
          />
        )}
      </View>
    );
  }
  return (
    <BudgetsView
      model={model}
      onEditMonthly={() => navigation.navigate('EditBudget', {})}
      onEditCategory={categoryId =>
        navigation.navigate('EditBudget', { categoryId })
      }
      onOpenBills={() => navigation.navigate('Bills')}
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
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  status: { flexShrink: 1, maxWidth: '40%', textAlign: 'right' },
  flex: { flex: 1 },
});
