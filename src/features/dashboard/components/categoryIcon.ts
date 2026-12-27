import type { CategoryId } from '../../../core/types';
import type { IconName } from '../../../ui';

/** One Lucide icon per spending category, for Home's recent transactions. */
export const CATEGORY_ICONS: Record<CategoryId, IconName> = {
  food: 'utensils',
  groceries: 'shopping-cart',
  transport: 'car',
  shopping: 'shopping-bag',
  bills: 'zap',
  rent: 'home',
  entertainment: 'film',
  health: 'heart-pulse',
  other: 'circle',
};

/** Income has no category; a wallet says "money in". */
export const INCOME_ICON: IconName = 'wallet';
