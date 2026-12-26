import { monthKeyOf } from '../../core/dates';
import { assertPaise } from '../../core/money';
import type { Account, CategoryId, Paise, Transaction } from '../../core/types';
import type { SqlDatabase, SqlExecutor } from '../db/SqlDatabase';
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

export type Expense = Extract<Transaction, { kind: 'expense' }>;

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
  /** One expense, for editing. Throws if missing or not an expense. */
  getExpense(id: string): Promise<Expense>;
  /** Replaces an expense's details, moving balances to match. Expenses only. */
  updateExpense(id: string, expense: NewExpense): Promise<Transaction>;
  /** Deletes an expense and gives its amount back to the account. Expenses only. */
  deleteExpense(id: string): Promise<void>;
}

function validated(expense: NewExpense) {
  const amount = assertPaise(expense.amount);
  const merchant = expense.merchant.trim();
  if (amount <= 0 || merchant.length === 0) {
    throw new RangeError(
      'An expense needs a positive amount and a description',
    );
  }
  return { amount, merchant };
}

/**
 * Applies (sign = 1) or reverses (sign = -1) an expense's effect on its
 * account. Spending lowers cash/bank/wallet balances and raises a card's
 * amount owed. Throws for an unknown account.
 */
async function applyExpenseToBalance(
  sql: SqlExecutor,
  accountId: string,
  amount: number,
  sign: 1 | -1,
): Promise<void> {
  const row = (
    await sql.execute('SELECT * FROM accounts WHERE id = ?', [accountId])
  ).rows[0];
  if (!row) {
    throw new RangeError('Unknown account');
  }
  const perSpend = rowToAccount(row).kind === 'credit_card' ? amount : -amount;
  await sql.execute(
    'UPDATE accounts SET balance_paise = balance_paise + ? WHERE id = ?',
    [sign * perSpend, accountId],
  );
}

/**
 * Inserts an expense and moves its account balance, inside a transaction the
 * caller already holds. Shared by quick-add and by confirming a captured spend,
 * so both follow exactly the same money rules.
 */
export async function insertExpenseWithBalance(
  sql: SqlExecutor,
  expense: NewExpense,
  createdAt: string,
): Promise<Expense> {
  const { amount, merchant } = validated(expense);
  const tx: Expense = {
    id: newId(),
    accountId: expense.accountId,
    currency: 'INR',
    kind: 'expense',
    amount,
    categoryId: expense.categoryId,
    merchant,
    occurredAt: expense.occurredAt,
  };
  await applyExpenseToBalance(sql, expense.accountId, amount, 1);
  await insertTransaction(sql, tx, createdAt);
  return tx;
}

async function loadExpense(sql: SqlExecutor, id: string): Promise<Expense> {
  const row = (
    await sql.execute('SELECT * FROM transactions WHERE id = ?', [id])
  ).rows[0];
  if (!row) {
    throw new RangeError('Unknown transaction');
  }
  const tx = rowToTransaction(row);
  if (tx.kind !== 'expense') {
    throw new RangeError('Only expenses can be edited or deleted');
  }
  return tx;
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
      validated(expense); // fail fast, before opening the database
      const db = await getDb();
      let saved: Expense | undefined;
      // Record the spend and move the account balance together, or not at all.
      await db.transaction(async sql => {
        saved = await insertExpenseWithBalance(sql, expense, now());
      });
      return saved as Expense;
    },

    async getExpense(id) {
      return loadExpense(await getDb(), id);
    },

    async updateExpense(id, expense) {
      const { amount, merchant } = validated(expense);
      const db = await getDb();
      let updated: Transaction | undefined;
      // Undo the old spend's effect and apply the new one in one step, so an
      // edit that changes the amount or the account never leaves balances off.
      await db.transaction(async sql => {
        const old = await loadExpense(sql, id);
        await applyExpenseToBalance(sql, old.accountId, old.amount, -1);
        await applyExpenseToBalance(sql, expense.accountId, amount, 1);
        await sql.execute(
          `UPDATE transactions
           SET account_id = ?, amount_paise = ?, category_id = ?, merchant = ?, occurred_at = ?
           WHERE id = ?`,
          [
            expense.accountId,
            amount,
            expense.categoryId,
            merchant,
            expense.occurredAt,
            id,
          ],
        );
        // A spend moved to another month can no longer pay the bill it was
        // linked to; unlink it so the bill is committed again (F2).
        if (monthKeyOf(old.occurredAt) !== monthKeyOf(expense.occurredAt)) {
          await sql.execute(
            'DELETE FROM bill_payments WHERE transaction_id = ?',
            [id],
          );
        }
        updated = {
          ...old,
          accountId: expense.accountId,
          amount,
          categoryId: expense.categoryId,
          merchant,
          occurredAt: expense.occurredAt,
        };
      });
      return updated as Transaction;
    },

    async deleteExpense(id) {
      const db = await getDb();
      await db.transaction(async sql => {
        const old = await loadExpense(sql, id);
        await applyExpenseToBalance(sql, old.accountId, old.amount, -1);
        await sql.execute('DELETE FROM transactions WHERE id = ?', [id]);
      });
    },
  };
}
