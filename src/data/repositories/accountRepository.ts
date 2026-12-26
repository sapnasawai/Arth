import { MAX_ENTRY_PAISE, assertPaise } from '../../core/money';
import {
  ACCOUNT_KINDS,
  type Account,
  type AccountKind,
  type Paise,
} from '../../core/types';
import type { SqlDatabase } from '../db/SqlDatabase';
import { newId } from '../security/random';
import { insertAccount, rowToAccount } from './rows';

export interface AccountWithUsage extends Account {
  /** How many transactions use this account; it can be deleted only at 0. */
  transactionCount: number;
}

export interface NewAccount {
  name: string;
  kind: AccountKind;
  /** For a credit card: the amount owed. Otherwise: the money in it. */
  balance: Paise;
}

export interface AccountRepository {
  listAccounts(): Promise<AccountWithUsage[]>;
  addAccount(input: NewAccount): Promise<Account>;
  /** The kind can't change: a card's balance means the opposite of a bank's. */
  updateAccount(
    id: string,
    input: { name: string; balance: Paise },
  ): Promise<void>;
  /** Only an unused account can be deleted, so no spend loses its account. */
  deleteAccount(id: string): Promise<void>;
}

/**
 * 9+ digits in a row looks like a bank account or card number, which Arth must
 * never store (SECURITY_BASELINE: no account numbers). Masked forms like
 * "••0000" or "XXXX1234" are fine.
 */
const LOOKS_LIKE_ACCOUNT_NUMBER = /\d{9,}/;

export function validateAccountName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0 || name.length > 40) {
    throw new RangeError('An account needs a name of up to 40 characters');
  }
  // Spaces and dashes are ignored, so "4111 1111 1111 1111" is caught too.
  if (LOOKS_LIKE_ACCOUNT_NUMBER.test(name.replace(/[\s-]/g, ''))) {
    throw new RangeError('Use a nickname, not an account or card number');
  }
  return name;
}

function validBalance(balance: Paise): Paise {
  if (assertPaise(balance) < 0 || balance > MAX_ENTRY_PAISE) {
    throw new RangeError('A balance must be between ₹0 and ₹1 crore');
  }
  return balance;
}

export function createAccountRepository(
  getDb: () => Promise<SqlDatabase>,
): AccountRepository {
  return {
    async listAccounts() {
      const db = await getDb();
      const { rows } = await db.execute(
        `SELECT a.*, (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id) AS transaction_count
         FROM accounts a ORDER BY a.name`,
      );
      return rows.map(row => ({
        ...rowToAccount(row),
        transactionCount: Number(row.transaction_count),
      }));
    },

    async addAccount(input) {
      if (!(ACCOUNT_KINDS as readonly string[]).includes(input.kind)) {
        throw new RangeError('Unknown account type');
      }
      const account: Account = {
        id: newId(),
        name: validateAccountName(input.name),
        kind: input.kind,
        currency: 'INR',
        balance: validBalance(input.balance),
      };
      const db = await getDb();
      await insertAccount(db, account);
      return account;
    },

    async updateAccount(id, input) {
      const name = validateAccountName(input.name);
      const balance = validBalance(input.balance);
      const db = await getDb();
      const { rowsAffected } = await db.execute(
        'UPDATE accounts SET name = ?, balance_paise = ? WHERE id = ?',
        [name, balance, id],
      );
      if (rowsAffected === 0) {
        throw new RangeError('No account with that id');
      }
    },

    async deleteAccount(id) {
      const db = await getDb();
      await db.transaction(async sql => {
        const used = await sql.execute(
          'SELECT COUNT(*) AS n FROM transactions WHERE account_id = ?',
          [id],
        );
        if (Number(used.rows[0]?.n) > 0) {
          throw new RangeError('This account has spends logged against it');
        }
        await sql.execute('DELETE FROM accounts WHERE id = ?', [id]);
      });
    },
  };
}
