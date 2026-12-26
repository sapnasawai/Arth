import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import type { CategoryRule } from '../../../core/categoryRules';
import type { CategoryRuleRepository } from '../../../data/repositories/categoryRuleRepository';
import type { RootStackScreenProps } from '../../../navigation/types';
import {
  Card,
  Screen,
  Text,
  categoryColor,
  categoryLabel,
  useAppTheme,
} from '../../../ui';
import { categoryRuleRepository } from '../categoryRulesService';

interface CategoryRulesViewProps {
  repository: Pick<CategoryRuleRepository, 'listRules' | 'deleteRule'>;
}

type State =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; rules: CategoryRule[] };

/**
 * The user's category rules (merchant → category), with delete. Rules are
 * created from the "Always use …" toggle when saving a spend, never here.
 */
export function CategoryRulesView({ repository }: CategoryRulesViewProps) {
  const { colors, spacing } = useAppTheme();
  const [state, setState] = useState<State>({ status: 'loading' });
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      setState({ status: 'ready', rules: await repository.listRules() });
    } catch {
      setState({ status: 'error' });
    }
  }, [repository]);

  useEffect(() => {
    load();
  }, [load]);

  function confirmDelete(rule: CategoryRule) {
    Alert.alert(
      'Delete this rule?',
      `New spends at “${rule.merchantName}” won't be set to ${categoryLabel(
        rule.categoryId,
      )} automatically. Spends already saved keep their category.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setFailed(false);
            try {
              await repository.deleteRule(rule.merchantKey);
              await load();
            } catch {
              // Not logged: the error could include the merchant name.
              setFailed(true);
            }
          },
        },
      ],
    );
  }

  if (state.status !== 'ready') {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        {state.status === 'error' ? (
          <Text variant="heading">Couldn't load your rules</Text>
        ) : (
          <ActivityIndicator
            color={colors.accent}
            accessibilityLabel="Loading rules"
          />
        )}
      </View>
    );
  }

  return (
    <Screen testID="category-rules">
      <Text tone="textMuted">
        A rule picks the category when you log a spend at that place. Create one
        with “Always use …” when you save a spend. Rules never change spends
        you've already saved.
      </Text>
      {failed ? (
        <Text tone="negative" accessibilityLiveRegion="polite">
          Couldn't delete. Please try again.
        </Text>
      ) : null}
      {state.rules.length === 0 ? (
        <View style={{ gap: spacing.sm }} testID="rules-empty">
          <Text variant="heading">No rules yet</Text>
          <Text tone="textMuted">
            Turn on “Always use …” when you save a spend, and Arth will pick
            that category next time.
          </Text>
        </View>
      ) : (
        <Card style={{ gap: spacing.xs }}>
          {state.rules.map(rule => (
            <View
              key={rule.merchantKey}
              style={[
                styles.row,
                { gap: spacing.md, paddingVertical: spacing.sm },
              ]}
            >
              <View
                accessible
                accessibilityLabel={`${rule.merchantName}: ${categoryLabel(
                  rule.categoryId,
                )}`}
                style={styles.flex}
              >
                <Text numberOfLines={1}>{rule.merchantName}</Text>
                <View style={[styles.row, { gap: spacing.xs }]}>
                  <View
                    style={[
                      styles.dot,
                      { backgroundColor: categoryColor(rule.categoryId) },
                    ]}
                  />
                  <Text variant="caption" tone="textMuted">
                    {categoryLabel(rule.categoryId)}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => confirmDelete(rule)}
                accessibilityRole="button"
                accessibilityLabel={`Delete rule for ${rule.merchantName}`}
                hitSlop={8}
                testID={`delete-rule-${rule.merchantKey}`}
              >
                <Text variant="label" tone="negative">
                  Delete
                </Text>
              </Pressable>
            </View>
          ))}
        </Card>
      )}
    </Screen>
  );
}

export function CategoryRulesScreen(
  _props: RootStackScreenProps<'CategoryRules'>,
) {
  return <CategoryRulesView repository={categoryRuleRepository} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
