import type { CategoryId } from '../../../core/types';
import { chartPalette } from '../../../ui';

const META: Record<CategoryId, { label: string; paletteIndex: number }> = {
  food: { label: 'Food & dining', paletteIndex: 0 },
  groceries: { label: 'Groceries', paletteIndex: 1 },
  transport: { label: 'Transport', paletteIndex: 2 },
  shopping: { label: 'Shopping', paletteIndex: 3 },
  bills: { label: 'Bills & utilities', paletteIndex: 4 },
  rent: { label: 'Rent', paletteIndex: 5 },
  entertainment: { label: 'Entertainment', paletteIndex: 6 },
  health: { label: 'Health', paletteIndex: 7 },
  other: { label: 'Other', paletteIndex: 8 },
};

export function categoryLabel(id: CategoryId): string {
  return META[id].label;
}

/** Fixed per category, so a category keeps its colour across every chart and list. */
export function categoryColor(id: CategoryId): string {
  return chartPalette[META[id].paletteIndex];
}

/** Marker colour for income rows (income has no spending category). */
export function incomeColor(): string {
  return chartPalette[1];
}
