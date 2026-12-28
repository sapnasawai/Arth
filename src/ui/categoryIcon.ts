import type { CategoryId } from '../core/types';
import type { IconName } from './icons/iconPaths';

const ICONS: Record<CategoryId, IconName> = {
  food: 'utensils',
  groceries: 'shopping-cart',
  transport: 'car',
  shopping: 'shopping-bag',
  bills: 'zap',
  rent: 'home',
  entertainment: 'film',
  health: 'heart-pulse',
  other: 'circle-dot',
};

/** The symbol for a spending category, the same in every list. Always shown beside the category's name. */
export function categoryIcon(id: CategoryId): IconName {
  return ICONS[id];
}

/** Money in (income) has no category; an arrow pointing in. */
export const INCOME_ICON: IconName = 'arrow-down-left';
