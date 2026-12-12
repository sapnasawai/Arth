import { assertPaise } from '../../core/money';
import type { Account, CategoryId, Paise, Transaction } from '../../core/types';
import type { SqlDatabase } from '../db/SqlDatabase';
import { newId } from '../security/random';
import {
  insertAccount,
  insertTransaction,
  rowToAccount,
  rowToTransaction,
} from './rows';

export interface NewExpense {
  amount: Paise;
  categoryId: CategoryId;
  accountId: string;
  /** What it was for; shown in lists. Must be non-empty. */
  merchant: string;
  occurredAt: string;
}

export interface QuickAddDefaults {
  accounts: Account[];
  categoryId: CategoryId | null;
  accountId: string;
}

export interface TransactionRepository {
  /** Every transaction, newest first. */
  listTransactions(): Promise<Transaction[]>;
  getQuickAddDefaults(): Promise<QuickAddDefaults>;
  addExpense(expense: NewExpense): Promise<Transaction>;
}

const DEFAULT_ACCOUNT: Omit<Account, 'id'> = {
  name: 'Cash',
  kind: 'cash',
  currency: 'INR',
  balance: 0,
};

export function createTransactionRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => string = () => new Date().toISOString(),
): TransactionRepository {
  return {
    async listTransactions() {
      const db = await getDb();
      const { rows } = await db.execute(
        'SELECT * FROM transactions ORDER BY occurred_at DESC, created_at DESC',
      );
      return rows.map(rowToTransaction);
    },

    async getQuickAddDefaults() {
      const db = await getDb();
      let accounts = (
        await db.execute('SELECT * FROM accounts ORDER BY name')
      ).rows.map(rowToAccount);
      // A brand-new user has no accounts yet; spending needs somewhere to come from.
      if (accounts.length === 0) {
        const cash = { id: newId(), ...DEFAULT_ACCOUNT };
        await insertAccount(db, cash);
        accounts = [cash];
      }

      const last = (
        await db.execute(
          `SELECT category_id, account_id FROM transactions
           WHERE kind = 'expense' ORDER BY created_at DESC, occurred_at DESC LIMIT 1`,
        )
      ).rows[0];
      const lastAccount = accounts.find(a => a.id === last?.account_id);
      const firstSpendable = accounts.find(a => a.kind !== 'credit_card');

      return {
        accounts,
        categoryId: (last?.category_id as CategoryId | undefined) ?? null,
        accountId: (lastAccount ?? firstSpendable ?? accounts[0]).id,
      };
    },

    async addExpense(expense) {
      const amount = assertPaise(expense.amount);
      const merchant = expense.merchant.trim();
      if (amount <= 0 || merchant.length === 0) {
        throw new RangeError(
          'An expense needs a positive amount and a description',
        );
      }
      const tx: Transaction = {
        id: newId(),
        accountId: expense.accountId,
        currency: 'INR',
        kind: 'expense',
        amount,
        categoryId: expense.categoryId,
        merchant,
        occurredAt: expense.occurredAt,
      };

      const db = await getDb();
      // Record the spend and move the account balance together, or not at all.
      await db.transaction(async sql => {
        const account = (
          await sql.execute('SELECT * FROM accounts WHERE id = ?', [
            expense.accountId,
          ])
        ).rows[0];
        if (!account) {
          throw new RangeError('Unknown account');
        }
        await insertTransaction(sql, tx, now());
        // Card balances are amounts owed, so spending on a card increases them.
        const delta =
          rowToAccount(account).kind === 'credit_card' ? amount : -amount;
        await sql.execute(
          'UPDATE accounts SET balance_paise = balance_paise + ? WHERE id = ?',
          [delta, expense.accountId],
        );
      });
      return tx;
    },
  };
}
