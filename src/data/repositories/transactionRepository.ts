import { shiftMonth } from '../../core/analytics';
import {
  entryOccurredAtProblem,
  monthKeyOf,
  storedEntryOccurredAt,
} from '../../core/dates';
import { validateIncomeSource } from '../../core/income';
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
  /**
   * When it happened (UTC ISO-8601). Defaults to now. Quick-add and edits
   * accept any instant from the back-dating limit up to now (T8); see
   * `assertEntryDate`.
   */
  occurredAt?: string;
}

export type Expense = Extract<Transaction, { kind: 'expense' }>;
export type Income = Extract<Transaction, { kind: 'income' }>;

export interface NewIncome {
  amount: Paise;
  /** A bank, cash or wallet account; income can't go into a credit card. */
  accountId: string;
  /** Free text such as "Salary" or "Freelance". Trimmed; no account numbers. */
  source: string;
  /** When it was received (UTC ISO-8601). Defaults to now; same rules as spends. */
  occurredAt?: string;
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
  /** One expense or income, for editing. Throws if missing or a refund. */
  getEditable(id: string): Promise<Expense | Income>;
  /** Replaces an expense's details, moving balances to match. Expenses only. */
  updateExpense(id: string, expense: NewExpense): Promise<Transaction>;
  /** Deletes an expense and gives its amount back to the account. Expenses only. */
  deleteExpense(id: string): Promise<void>;
  /** Records income and raises the account's balance, atomically. */
  addIncome(income: NewIncome): Promise<Income>;
  /** Replaces an income's details, moving balances to match. Income only. */
  updateIncome(id: string, income: NewIncome): Promise<Income>;
  /** Deletes an income and takes its amount back off the account. Income only. */
  deleteIncome(id: string): Promise<void>;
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

function validatedIncome(income: NewIncome) {
  const amount = assertPaise(income.amount);
  if (amount <= 0) {
    throw new RangeError('Income needs a positive amount');
  }
  return { amount, source: validateIncomeSource(income.source) };
}

/**
 * Rejects a user-chosen date in the future (beyond a small clock-skew
 * allowance) or before the back-dating limit. The screen only offers valid
 * days; this is the boundary check for anything that bypasses it.
 */
function assertEntryDate(occurredAt: string, nowIso: string): string {
  const problem = entryOccurredAtProblem(occurredAt, nowIso);
  if (problem === 'future') {
    throw new RangeError('A transaction can’t be dated in the future');
  }
  if (problem === 'too_old') {
    throw new RangeError('That date is too far back');
  }
  if (problem === 'invalid') {
    throw new RangeError('Invalid date');
  }
  return storedEntryOccurredAt(occurredAt, nowIso);
}

/**
 * Applies (sign = 1) or reverses (sign = -1) an income's effect on its
 * account: money in raises a bank, cash or wallet balance. A card's balance is
 * an amount owed, so income can't be received into one (paying a card bill is
 * a transfer, F1). Throws for an unknown account or a card.
 */
async function applyIncomeToBalance(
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
  if (rowToAccount(row).kind === 'credit_card') {
    throw new RangeError('Income must go into a bank, cash or wallet account');
  }
  await sql.execute(
    'UPDATE accounts SET balance_paise = balance_paise + ? WHERE id = ?',
    [sign * amount, accountId],
  );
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
    occurredAt: expense.occurredAt ?? createdAt,
  };
  await applyExpenseToBalance(sql, expense.accountId, amount, 1);
  await insertTransaction(sql, tx, createdAt);
  return tx;
}

async function loadTransaction(
  sql: SqlExecutor,
  id: string,
): Promise<Transaction> {
  const row = (
    await sql.execute('SELECT * FROM transactions WHERE id = ?', [id])
  ).rows[0];
  if (!row) {
    throw new RangeError('Unknown transaction');
  }
  return rowToTransaction(row);
}

async function loadIncome(sql: SqlExecutor, id: string): Promise<Income> {
  const tx = await loadTransaction(sql, id);
  if (tx.kind !== 'income') {
    throw new RangeError('Only income can be edited or deleted here');
  }
  return tx;
}

async function loadExpense(sql: SqlExecutor, id: string): Promise<Expense> {
  const tx = await loadTransaction(sql, id);
  if (tx.kind !== 'expense') {
    throw new RangeError('Only expenses can be edited or deleted');
  }
  return tx;
}

/**
 * The date an edit should store. Omitted or unchanged keeps the saved one,
 * even if it is now older than the back-dating limit, so editing an old
 * entry's amount never fails on its date. A new date must pass the same check
 * as adding.
 */
function editedDate(
  old: Transaction,
  requested: string | undefined,
  nowIso: string,
): string {
  if (requested === undefined || requested === old.occurredAt) {
    return old.occurredAt;
  }
  return assertEntryDate(requested, nowIso);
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
      const at = now();
      const occurredAt = assertEntryDate(expense.occurredAt ?? at, at);
      const db = await getDb();
      let saved: Expense | undefined;
      // Record the spend and move the account balance together, or not at all.
      await db.transaction(async sql => {
        saved = await insertExpenseWithBalance(
          sql,
          { ...expense, occurredAt },
          at,
        );
      });
      return saved as Expense;
    },

    async getEditable(id) {
      const tx = await loadTransaction(await getDb(), id);
      // Refunds only come from seed data today and have no editor.
      if (tx.kind === 'refund') {
        throw new RangeError('Refunds cannot be edited');
      }
      return tx;
    },

    async updateExpense(id, expense) {
      const { amount, merchant } = validated(expense);
      const db = await getDb();
      let updated: Transaction | undefined;
      // Undo the old spend's effect and apply the new one in one step, so an
      // edit that changes the amount or the account never leaves balances off.
      await db.transaction(async sql => {
        const old = await loadExpense(sql, id);
        const occurredAt = editedDate(old, expense.occurredAt, now());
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
            occurredAt,
            id,
          ],
        );
        // A spend moved to another month may no longer pay the bill it was
        // linked to; unlink it so the bill is committed again (F2). It still
        // pays a bill for its new month or the month before: a bill paid
        // late (December's rent on 3 January) stays paid if the spend is
        // re-dated to 31 December, instead of inviting a duplicate.
        const newMonth = monthKeyOf(occurredAt);
        if (monthKeyOf(old.occurredAt) !== newMonth) {
          await sql.execute(
            'DELETE FROM bill_payments WHERE transaction_id = ? AND month NOT IN (?, ?)',
            [id, newMonth, shiftMonth(newMonth, -1)],
          );
        }
        updated = {
          ...old,
          accountId: expense.accountId,
          amount,
          categoryId: expense.categoryId,
          merchant,
          occurredAt,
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

    async addIncome(income) {
      const { amount, source } = validatedIncome(income); // fail fast
      const at = now();
      const occurredAt = assertEntryDate(income.occurredAt ?? at, at);
      const db = await getDb();
      const tx: Income = {
        id: newId(),
        accountId: income.accountId,
        currency: 'INR',
        kind: 'income',
        amount,
        source,
        occurredAt,
      };
      // Record the income and move the account balance together, or not at all.
      await db.transaction(async sql => {
        await applyIncomeToBalance(sql, income.accountId, amount, 1);
        await insertTransaction(sql, tx, at);
      });
      return tx;
    },

    async updateIncome(id, income) {
      const { amount, source } = validatedIncome(income);
      const db = await getDb();
      let updated: Income | undefined;
      await db.transaction(async sql => {
        const old = await loadIncome(sql, id);
        const occurredAt = editedDate(old, income.occurredAt, now());
        await applyIncomeToBalance(sql, old.accountId, old.amount, -1);
        await applyIncomeToBalance(sql, income.accountId, amount, 1);
        await sql.execute(
          `UPDATE transactions
           SET account_id = ?, amount_paise = ?, source = ?, occurred_at = ?
           WHERE id = ?`,
          [income.accountId, amount, source, occurredAt, id],
        );
        updated = {
          ...old,
          accountId: income.accountId,
          amount,
          source,
          occurredAt,
        };
      });
      return updated as Income;
    },

    async deleteIncome(id) {
      const db = await getDb();
      await db.transaction(async sql => {
        const old = await loadIncome(sql, id);
        await applyIncomeToBalance(sql, old.accountId, old.amount, -1);
        await sql.execute('DELETE FROM transactions WHERE id = ?', [id]);
      });
    },
  };
}
