import type { Insight } from '../../core/insights';
import { formatInr } from '../../core/money';
import { categoryLabel } from '../../ui';

/** Plain-language sentence for one insight. Amounts are masked when hidden. */
export function insightText(insight: Insight, hidden = false): string {
  const inr = (paise: number) => (hidden ? '₹ ••••' : formatInr(paise));
  switch (insight.kind) {
    case 'category_change': {
      const more = insight.changePercent > 0;
      return `${categoryLabel(insight.categoryId)}: ${Math.abs(
        insight.changePercent,
      )}% ${more ? 'more' : 'less'} than by this time last month (${inr(
        insight.thisMonth,
      )} vs ${inr(insight.lastMonthSameDays)}).`;
    }
    case 'small_spends':
      return `Small spends under ₹100 add up: ${inr(insight.total)} across ${
        insight.count
      } spends this month.`;
    case 'frequent_merchant':
      return `You spent at ${insight.merchant} ${
        insight.count
      } times this month (${inr(insight.total)}).`;
  }
}
