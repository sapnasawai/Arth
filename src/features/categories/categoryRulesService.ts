import { getAppDatabase } from '../../data/db/appDatabase';
import { createCategoryRuleRepository } from '../../data/repositories/categoryRuleRepository';

/** The app's category rules, stored in the encrypted database. */
export const categoryRuleRepository =
  createCategoryRuleRepository(getAppDatabase);
