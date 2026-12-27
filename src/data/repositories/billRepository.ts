import { monthKeyOf, recentMonthKeys } from '../../core/dates';
import { MAX_ENTRY_PAISE, assertPaise } from '../../core/money';
import {
  CATEGORY_IDS,
  type Account,
  type BillPayment,
  type CategoryId,
  type MonthKey,
  type Paise,
  type RecurringBill,
} from '../../core/types';
import type { SqlDatabase, SqlExecutor } from '../db/SqlDatabase';
import { newId } from '../security/random';
import {
  BILL_PAYMENTS_SQL,
  insertBill,
  insertBillPayment,
  rowToAccount,
  rowToBill,
  rowToBillPayment,
  rowToTransaction,
} from './rows';
import {
  insertExpenseWithBalance,
  type Expense,
} from './transactionRepository';

export interface BillInput {
  name: string;
  amount: Paise;
  dueDay: number;
  categoryId: CategoryId;
}

export interface BillsData {
  bills: RecurringBill[];
  payments: BillPayment[];
  accounts: Account[];
}

export interface BillRepository {
  getBillsData(): Promise<BillsData>;
  addBill(input: BillInput): Promise<RecurringBill>;
  /** Changes apply to months not yet paid; a paid month keeps its expected amount (O8). */
  updateBill(id: string, input: BillInput): Promise<void>;
  /** Removes the bill and its paid marks. The spends that paid it are kept. */
  deleteBill(id: string): Promise<void>;
  /**
   * Records a new spend (dated now, so it counts in this month, O6) and marks
   * the bill paid for `month`, atomically. `month` is this month or last
   * month: a late payment for last month's bill must not mark this month's.
   */
  markPaidWithNewSpend(
    billId: string,
    payment: { amount: Paise; accountId: string; month: MonthKey },
  ): Promise<void>;
  /** Marks the bill paid for `month` by a spend the user already logged (O9). */
  markPaidWithExisting(
    billId: string,
    transactionId: string,
    month: MonthKey,
  ): Promise<void>;
  /**
   * Unlinked expenses from this month or last that could be the payment, the
   * bill's category and nearest amount first. All categories are offered: a
   * payment logged under another category must still be linkable, or it would
   * be recorded twice.
   */
  listLinkCandidates(billId: string): Promise<Expense[]>;
  /**
   * Clears this month's paid mark. The spend itself is kept, so until the user
   * deletes it the money counts twice (spent and committed): the safe direction.
   */
  unmarkPaid(billId: string): Promise<void>;
}

function validBill(input: BillInput): BillInput {
  const name = input.name.trim();
  const amount = assertPaise(input.amount);
  if (name.length === 0 || name.length > 60) {
    throw new RangeError('A bill needs a name of up to 60 characters');
  }
  if (amount <= 0 || amount > MAX_ENTRY_PAISE) {
    throw new RangeError(
      'A bill amount must be more than ₹0 and at most ₹1 crore',
    );
  }
  if (
    !Number.isInteger(input.dueDay) ||
    input.dueDay < 1 ||
    input.dueDay > 31
  ) {
    throw new RangeError('The due day must be between 1 and 31');
  }
  if (!(CATEGORY_IDS as readonly string[]).includes(input.categoryId)) {
    throw new RangeError('Unknown category');
  }
  return { ...input, name, amount };
}

async function loadBill(sql: SqlExecutor, id: string): Promise<RecurringBill> {
  const row = (
    await sql.execute('SELECT * FROM recurring_bills WHERE id = ?', [id])
  ).rows[0];
  if (!row) {
    throw new RangeError('No bill with that id');
  }
  return rowToBill(row);
}

/** Only this month and last month can be marked; anything older has ended (O5). */
function assertMarkableMonth(month: MonthKey, at: string): void {
  if (!recentMonthKeys(at, 2).includes(month)) {
    throw new RangeError('Only this month or last month can be marked paid');
  }
}

async function assertUnpaid(sql: SqlExecutor, billId: string, month: string) {
  const existing = await sql.execute(
    'SELECT 1 FROM bill_payments WHERE bill_id = ? AND month = ?',
    [billId, month],
  );
  if (existing.rows.length > 0) {
    throw new RangeError('This bill is already marked paid for that month');
  }
}

export function createBillRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => string = () => new Date().toISOString(),
): BillRepository {
  return {
    async getBillsData() {
      const db = await getDb();
      const [bills, payments, accounts] = await Promise.all([
        db.execute('SELECT * FROM recurring_bills ORDER BY due_day, name'),
        db.execute(BILL_PAYMENTS_SQL),
        db.execute('SELECT * FROM accounts ORDER BY name'),
      ]);
      return {
        bills: bills.rows.map(rowToBill),
        payments: payments.rows.map(rowToBillPayment),
        accounts: accounts.rows.map(rowToAccount),
      };
    },

    async addBill(input) {
      const bill: RecurringBill = { id: newId(), ...validBill(input) };
      const db = await getDb();
      await insertBill(db, bill);
      return bill;
    },

    async updateBill(id, input) {
      const valid = validBill(input);
      const db = await getDb();
      const { rowsAffected } = await db.execute(
        'UPDATE recurring_bills SET name = ?, amount_paise = ?, due_day = ?, category_id = ? WHERE id = ?',
        [valid.name, valid.amount, valid.dueDay, valid.categoryId, id],
      );
      if (rowsAffected === 0) {
        throw new RangeError('No bill with that id');
      }
    },

    async deleteBill(id) {
      const db = await getDb();
      // Paid marks go with the bill (ON DELETE CASCADE); the spends stay.
      await db.execute('DELETE FROM recurring_bills WHERE id = ?', [id]);
    },

    async markPaidWithNewSpend(billId, { amount, accountId, month }) {
      const at = now();
      // The month comes from the screen, so a tap just after midnight still
      // marks the month the user saw, not the new one.
      assertMarkableMonth(month, at);
      const db = await getDb();
      await db.transaction(async sql => {
        const bill = await loadBill(sql, billId);
        await assertUnpaid(sql, billId, month);
        const expense = await insertExpenseWithBalance(
          sql,
          {
            amount,
            categoryId: bill.categoryId,
            accountId,
            merchant: bill.name,
            occurredAt: at,
          },
          at,
        );
        await insertBillPayment(
          sql,
          { billId, month, transactionId: expense.id, expected: bill.amount },
          at,
        );
      });
    },

    async markPaidWithExisting(billId, transactionId, month) {
      const at = now();
      assertMarkableMonth(month, at);
      const db = await getDb();
      await db.transaction(async sql => {
        const bill = await loadBill(sql, billId);
        await assertUnpaid(sql, billId, month);
        const row = (
          await sql.execute('SELECT * FROM transactions WHERE id = ?', [
            transactionId,
          ])
        ).rows[0];
        const tx = row ? rowToTransaction(row) : null;
        if (
          !tx ||
          tx.kind !== 'expense' ||
          !recentMonthKeys(at, 2).includes(monthKeyOf(tx.occurredAt))
        ) {
          throw new RangeError('Pick a spend from this month or last month');
        }
        // UNIQUE(transaction_id) also stops one spend paying two bills.
        await insertBillPayment(
          sql,
          { billId, month, transactionId, expected: bill.amount },
          at,
        );
      });
    },

    async listLinkCandidates(billId) {
      const months = recentMonthKeys(now(), 2);
      const db = await getDb();
      const bill = await loadBill(db, billId);
      const { rows } = await db.execute(
        `SELECT * FROM transactions
         WHERE kind = 'expense'
           AND id NOT IN (SELECT transaction_id FROM bill_payments)
         ORDER BY occurred_at DESC`,
      );
      return rows
        .map(rowToTransaction)
        .filter(
          (tx): tx is Expense =>
            tx.kind === 'expense' && months.includes(monthKeyOf(tx.occurredAt)),
        )
        .sort(
          (a, b) =>
            Number(b.categoryId === bill.categoryId) -
              Number(a.categoryId === bill.categoryId) ||
            Math.abs(a.amount - bill.amount) -
              Math.abs(b.amount - bill.amount) ||
            Date.parse(b.occurredAt) - Date.parse(a.occurredAt),
        )
        .slice(0, 10);
    },

    async unmarkPaid(billId) {
      const db = await getDb();
      await db.execute(
        'DELETE FROM bill_payments WHERE bill_id = ? AND month = ?',
        [billId, monthKeyOf(now())],
      );
    },
  };
}
