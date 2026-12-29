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
  Button,
  ListRow,
  ListSection,
  Screen,
  Text,
  categoryIcon,
  categoryLabel,
  useAnnounce,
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
  useAnnounce(failed ? "Couldn't delete. Please try again." : null);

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
      <View
        style={[
          styles.center,
          { backgroundColor: colors.background, padding: spacing.xl },
        ]}
      >
        {state.status === 'error' ? (
          <View style={{ gap: spacing.md, alignItems: 'center' }}>
            <Text variant="heading" accessibilityRole="header">
              Couldn't load your rules
            </Text>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => {
                setState({ status: 'loading' });
                load();
              }}
              testID="rules-retry"
            />
          </View>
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
        <Text
          tone="negative"
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          Couldn't delete. Please try again.
        </Text>
      ) : null}
      {state.rules.length === 0 ? (
        <View style={{ gap: spacing.sm }} testID="rules-empty">
          <Text variant="heading" accessibilityRole="header">
            No rules yet
          </Text>
          <Text tone="textMuted">
            Turn on “Always use …” when you save a spend, and Arth will pick
            that category next time.
          </Text>
        </View>
      ) : (
        <ListSection title="Your rules" separatorInset="leading">
          {state.rules.map(rule => (
            <View key={rule.merchantKey} style={styles.row}>
              {/* The rule is read as one item; Delete stays its own button
                  (a button inside a grouped element can't be reached). */}
              <View style={styles.flex}>
                <ListRow
                  icon={categoryIcon(rule.categoryId)}
                  title={rule.merchantName}
                  wrap
                  subtitle={categoryLabel(rule.categoryId)}
                  accessibilityLabel={`${rule.merchantName}: ${categoryLabel(
                    rule.categoryId,
                  )}`}
                />
              </View>
              <Pressable
                onPress={() => confirmDelete(rule)}
                accessibilityRole="button"
                accessibilityLabel={`Delete rule for ${rule.merchantName}`}
                testID={`delete-rule-${rule.merchantKey}`}
                style={({ pressed }) => [
                  styles.delete,
                  { paddingRight: spacing.lg, paddingLeft: spacing.sm },
                  pressed && styles.pressed,
                ]}
              >
                <Text variant="label" tone="negative">
                  Delete
                </Text>
              </Pressable>
            </View>
          ))}
        </ListSection>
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
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  delete: { minHeight: 48, justifyContent: 'center' },
  pressed: { opacity: 0.6 },
});
