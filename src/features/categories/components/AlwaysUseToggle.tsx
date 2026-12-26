import type { RuleOffer } from '../../../core/categoryRules';
import type { CategoryId } from '../../../core/types';
import { Toggle, categoryLabel } from '../../../ui';

interface AlwaysUseToggleProps {
  offer: RuleOffer;
  categoryId: CategoryId;
  value: boolean;
  onValueChange: (on: boolean) => void;
  disabled?: boolean;
  testID?: string;
}

/** "Always use Food & dining for “Test Cafe”" — creates a rule only when switched on. */
export function AlwaysUseToggle({
  offer,
  categoryId,
  value,
  onValueChange,
  disabled,
  testID = 'always-use',
}: AlwaysUseToggleProps) {
  if (!offer.offer) {
    return null;
  }
  return (
    <Toggle
      label={`Always use ${categoryLabel(categoryId)} for “${
        offer.merchantName
      }”`}
      hint={
        offer.replaces
          ? `Replaces your rule (${categoryLabel(
              offer.replaces,
            )}). Saved spends aren't changed.`
          : "For future spends. Saved spends aren't changed."
      }
      value={value}
      onValueChange={onValueChange}
      disabled={disabled}
      testID={testID}
    />
  );
}
