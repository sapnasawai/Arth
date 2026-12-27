import { MAX_ENTRY_PAISE, assertPaise } from '../../core/money';
import { looksLikeAccountNumber } from '../../core/sensitiveText';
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
  /** How many transactions use this account. */
  transactionCount: number;
  /** How many transfers move money from or to it. Deletable only when both are 0. */
  transferCount: number;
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
  /** Only an unused account can be deleted, so no spend or transfer loses its account. */
  deleteAccount(id: string): Promise<void>;
}

export function validateAccountName(raw: string): string {
  const name = raw.trim();
  if (name.length === 0 || name.length > 40) {
    throw new RangeError('An account needs a name of up to 40 characters');
  }
  // 9+ digits, ignoring separators and in any script (see looksLikeAccountNumber).
  if (looksLikeAccountNumber(name)) {
    throw new RangeError('Use a nickname, not an account or card number');
  }
  return name;
}

/**
 * ₹0 to ₹1 crore. A credit card may also be negative, down to −₹1 crore: a
 * credit after overpaying (e.g. a transfer larger than the due), which must
 * survive renaming the card.
 */
function validBalance(balance: Paise, kind: AccountKind): Paise {
  const min = kind === 'credit_card' ? -MAX_ENTRY_PAISE : 0;
  if (assertPaise(balance) < min || balance > MAX_ENTRY_PAISE) {
    throw new RangeError(
      kind === 'credit_card'
        ? 'A card balance must be between −₹1 crore (credit) and ₹1 crore'
        : 'A balance must be between ₹0 and ₹1 crore',
    );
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
        `SELECT a.*,
           (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id) AS transaction_count,
           (SELECT COUNT(*) FROM transfers x
             WHERE x.from_account_id = a.id OR x.to_account_id = a.id) AS transfer_count
         FROM accounts a ORDER BY a.name`,
      );
      return rows.map(row => ({
        ...rowToAccount(row),
        transactionCount: Number(row.transaction_count),
        transferCount: Number(row.transfer_count),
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
        balance: validBalance(input.balance, input.kind),
      };
      const db = await getDb();
      await insertAccount(db, account);
      return account;
    },

    async updateAccount(id, input) {
      const name = validateAccountName(input.name);
      const db = await getDb();
      // The stored kind decides the allowed range, never the caller.
      const row = (
        await db.execute('SELECT * FROM accounts WHERE id = ?', [id])
      ).rows[0];
      if (!row) {
        throw new RangeError('No account with that id');
      }
      const balance = validBalance(input.balance, rowToAccount(row).kind);
      await db.execute(
        'UPDATE accounts SET name = ?, balance_paise = ? WHERE id = ?',
        [name, balance, id],
      );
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
        // A transfer's reversal needs both its accounts (and the foreign key
        // would refuse anyway), so a used account stays.
        const moved = await sql.execute(
          'SELECT COUNT(*) AS n FROM transfers WHERE from_account_id = ? OR to_account_id = ?',
          [id, id],
        );
        if (Number(moved.rows[0]?.n) > 0) {
          throw new RangeError('This account has transfers logged against it');
        }
        await sql.execute('DELETE FROM accounts WHERE id = ?', [id]);
      });
    },
  };
}
