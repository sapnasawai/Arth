import {
  isCategoryId,
  matchCategory,
  merchantDisplayName,
  normaliseMerchant,
  type CategoryRule,
} from '../../core/categoryRules';
import type { CategoryId } from '../../core/types';
import type { SqlDatabase, SqlRow } from '../db/SqlDatabase';

export interface CategoryRuleRepository {
  /** Every rule, alphabetically by merchant. Rows that fail validation are skipped. */
  listRules(): Promise<CategoryRule[]>;
  /**
   * Creates or replaces the rule for this merchant (matched by its normalised
   * key). Only call this after the user explicitly asked for it. Changes the
   * category of future spends only; saved spends are never rewritten.
   */
  upsertRule(merchant: string, categoryId: CategoryId): Promise<CategoryRule>;
  /** Removes a rule by its key. Spends it categorised keep their category. */
  deleteRule(merchantKey: string): Promise<void>;
  /** The rule's category for this merchant, or null. */
  findFor(merchant: string): Promise<CategoryId | null>;
}

// Rows from storage are external data: validated before the types are trusted.
// An invalid row is skipped rather than failing the whole list, the same as
// category_budgets — one bad rule shouldn't stop spends being logged.
function rowToRule(row: SqlRow): CategoryRule | null {
  const { merchant_key: key, merchant_name: name, category_id: category } = row;
  if (
    typeof key !== 'string' ||
    typeof name !== 'string' ||
    key === '' ||
    name === '' ||
    // A key written by an older normaliser no longer matches anything.
    normaliseMerchant(key) !== key ||
    !isCategoryId(category)
  ) {
    return null;
  }
  return { merchantKey: key, merchantName: name, categoryId: category };
}

export function createCategoryRuleRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => string = () => new Date().toISOString(),
): CategoryRuleRepository {
  async function listRules(): Promise<CategoryRule[]> {
    const db = await getDb();
    const { rows } = await db.execute(
      'SELECT merchant_key, merchant_name, category_id FROM category_rules ORDER BY merchant_key',
    );
    return rows
      .map(rowToRule)
      .filter((rule): rule is CategoryRule => rule !== null);
  }

  return {
    listRules,

    async upsertRule(merchant, categoryId) {
      const merchantKey = normaliseMerchant(merchant);
      const merchantName = merchantDisplayName(merchant);
      if (merchantKey === '' || merchantName === '') {
        throw new RangeError('A rule needs a merchant name');
      }
      // A key that isn't a fixed point would be stored but then skipped on
      // read, so the rule would never apply. Refuse it instead.
      if (normaliseMerchant(merchantKey) !== merchantKey) {
        throw new RangeError('Merchant name could not be normalised');
      }
      if (!isCategoryId(categoryId)) {
        throw new RangeError('Unknown category');
      }
      const at = now();
      const db = await getDb();
      // Same key → same merchant: the newest wording and category win.
      await db.execute(
        `INSERT INTO category_rules (merchant_key, merchant_name, category_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT (merchant_key) DO UPDATE SET
           merchant_name = excluded.merchant_name,
           category_id = excluded.category_id,
           updated_at = excluded.updated_at`,
        [merchantKey, merchantName, categoryId, at, at],
      );
      return { merchantKey, merchantName, categoryId };
    },

    async deleteRule(merchantKey) {
      const db = await getDb();
      await db.execute('DELETE FROM category_rules WHERE merchant_key = ?', [
        merchantKey,
      ]);
    },

    async findFor(merchant) {
      // Matched in TypeScript, not SQL, so lookup and listing apply exactly the
      // same validation and the same matching rule.
      return matchCategory(merchant, await listRules());
    },
  };
}
