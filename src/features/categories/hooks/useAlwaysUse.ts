import { useState } from 'react';
import {
  normaliseMerchant,
  ruleOfferFor,
  type CategoryRule,
  type RuleOffer,
} from '../../../core/categoryRules';
import type { CategoryId } from '../../../core/types';

export interface AlwaysUseChoice {
  offer: RuleOffer;
  /** True only when the user turned the toggle on for exactly this merchant and category. */
  learn: boolean;
  setLearn: (on: boolean) => void;
}

/**
 * State for the "Always use <category> for <merchant>" toggle on a save form.
 *
 * Starts OFF (see `ruleOfferFor`). Turning it on agrees to one specific
 * statement, so changing the merchant or the category afterwards turns it off
 * again: the user never saves a rule they didn't see.
 */
export function useAlwaysUse(
  merchant: string,
  categoryId: CategoryId,
  rules: readonly CategoryRule[] | null,
): AlwaysUseChoice {
  const [acceptedFor, setAcceptedFor] = useState<string | null>(null);
  const offer: RuleOffer = rules
    ? ruleOfferFor(merchant, categoryId, rules)
    : { offer: false };
  // What the user would be agreeing to; the key, so spacing edits don't reset it.
  const statement = offer.offer
    ? `${normaliseMerchant(merchant)}\u0000${categoryId}`
    : null;
  return {
    offer,
    learn: statement !== null && acceptedFor === statement,
    setLearn: on => setAcceptedFor(on ? statement : null),
  };
}
