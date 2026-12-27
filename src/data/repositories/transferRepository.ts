import { assertPaise } from '../../core/money';
import {
  assertValidTransfer,
  normaliseTransferNote,
  transferEffects,
  type Transfer,
  type TransferInput,
  type TransferListItem,
} from '../../core/transfers';
import type { Account } from '../../core/types';
import type { SqlDatabase, SqlExecutor, SqlRow } from '../db/SqlDatabase';
import { newId } from '../security/random';
import { rowToAccount } from './rows';

export interface NewTransfer extends TransferInput {
  occurredAt: string;
}

export interface TransferRepository {
  /** Every transfer with its accounts' names, newest first. */
  listTransfers(): Promise<TransferListItem[]>;
  /** One transfer, for editing. Throws if it doesn't exist. */
  getTransfer(id: string): Promise<Transfer>;
  /** The accounts money can move between, by name. */
  listAccounts(): Promise<Account[]>;
  /** Records a transfer and moves both balances, atomically. */
  addTransfer(input: NewTransfer): Promise<Transfer>;
  /** Reverses the old transfer exactly and applies the new details, atomically. */
  updateTransfer(id: string, input: NewTransfer): Promise<Transfer>;
  /** Deletes a transfer and reverses its effect on both balances, atomically. */
  deleteTransfer(id: string): Promise<void>;
}

// Rows from storage are external data: validate before trusting the types.

function text(row: SqlRow, column: string): string {
  const value = row[column];
  if (typeof value !== 'string') {
    throw new TypeError(`Expected text in column ${column}`);
  }
  return value;
}

export function rowToTransfer(row: SqlRow): Transfer {
  const amount = assertPaise(Number(row.amount_paise));
  if (amount <= 0) {
    throw new RangeError('Expected a positive amount in column amount_paise');
  }
  if (row.currency !== 'INR') {
    throw new RangeError('Unexpected value in column currency');
  }
  const occurredAt = text(row, 'occurred_at');
  if (Number.isNaN(Date.parse(occurredAt))) {
    throw new RangeError('Invalid occurred_at');
  }
  const fromAccountId = text(row, 'from_account_id');
  const toAccountId = text(row, 'to_account_id');
  if (fromAccountId === toAccountId) {
    throw new RangeError('A transfer must be between two accounts');
  }
  const note = row.note == null ? null : text(row, 'note');
  return {
    id: text(row, 'id'),
    kind: 'transfer',
    fromAccountId,
    toAccountId,
    currency: 'INR',
    amount,
    occurredAt,
    note,
  };
}

function rowToListItem(row: SqlRow): TransferListItem {
  return {
    ...rowToTransfer(row),
    fromName: text(row, 'from_name'),
    toName: text(row, 'to_name'),
  };
}

/** Every transfer with its account names; shared with the CSV export. */
export async function readTransferListItems(
  sql: SqlExecutor,
  order: 'ASC' | 'DESC',
): Promise<TransferListItem[]> {
  const direction = order === 'ASC' ? 'ASC' : 'DESC'; // never interpolate input
  const { rows } = await sql.execute(
    `SELECT t.*, f.name AS from_name, d.name AS to_name
     FROM transfers t
     JOIN accounts f ON f.id = t.from_account_id
     JOIN accounts d ON d.id = t.to_account_id
     ORDER BY t.occurred_at ${direction}, t.created_at ${direction}`,
  );
  return rows.map(rowToListItem);
}

async function loadAccount(sql: SqlExecutor, id: string): Promise<Account> {
  const row = (await sql.execute('SELECT * FROM accounts WHERE id = ?', [id]))
    .rows[0];
  if (!row) {
    throw new RangeError('Unknown account');
  }
  return rowToAccount(row);
}

async function loadTransfer(sql: SqlExecutor, id: string): Promise<Transfer> {
  const row = (await sql.execute('SELECT * FROM transfers WHERE id = ?', [id]))
    .rows[0];
  if (!row) {
    throw new RangeError('Unknown transfer');
  }
  return rowToTransfer(row);
}

/**
 * Applies (sign 1) or reverses (sign -1) a transfer's effect on both balances
 * inside the caller's database transaction. Kinds are read from the database,
 * never trusted from input; an account's kind can't change, so a reversal
 * always undoes exactly what was applied.
 */
async function applyToBalances(
  sql: SqlExecutor,
  t: Pick<Transfer, 'fromAccountId' | 'toAccountId' | 'amount'>,
  sign: 1 | -1,
): Promise<void> {
  const from = await loadAccount(sql, t.fromAccountId);
  const to = await loadAccount(sql, t.toAccountId);
  for (const change of transferEffects(from, to, t.amount, sign)) {
    await sql.execute(
      'UPDATE accounts SET balance_paise = balance_paise + ? WHERE id = ?',
      [change.delta, change.accountId],
    );
  }
}

function validated(input: NewTransfer) {
  assertValidTransfer(input, null);
  if (Number.isNaN(Date.parse(input.occurredAt))) {
    throw new RangeError('A transfer needs a valid date');
  }
  return { note: normaliseTransferNote(input.note) };
}

export function createTransferRepository(
  getDb: () => Promise<SqlDatabase>,
  now: () => string = () => new Date().toISOString(),
): TransferRepository {
  return {
    async listTransfers() {
      return readTransferListItems(await getDb(), 'DESC');
    },

    async getTransfer(id) {
      return loadTransfer(await getDb(), id);
    },

    async listAccounts() {
      const db = await getDb();
      const { rows } = await db.execute('SELECT * FROM accounts ORDER BY name');
      return rows.map(rowToAccount);
    },

    async addTransfer(input) {
      const { note } = validated(input); // fail fast, before opening the database
      const transfer: Transfer = {
        id: newId(),
        kind: 'transfer',
        fromAccountId: input.fromAccountId,
        toAccountId: input.toAccountId,
        currency: 'INR',
        amount: input.amount,
        occurredAt: input.occurredAt,
        note,
      };
      const db = await getDb();
      // Both balances and the record change together, or not at all.
      await db.transaction(async sql => {
        await applyToBalances(sql, transfer, 1);
        await sql.execute(
          `INSERT INTO transfers
            (id, from_account_id, to_account_id, amount_paise, currency, note, occurred_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            transfer.id,
            transfer.fromAccountId,
            transfer.toAccountId,
            transfer.amount,
            transfer.currency,
            transfer.note,
            transfer.occurredAt,
            now(),
          ],
        );
      });
      return transfer;
    },

    async updateTransfer(id, input) {
      const { note } = validated(input);
      const db = await getDb();
      let updated: Transfer | undefined;
      // Undo the old transfer and apply the new one in one step, so changing
      // the amount or either account never leaves a balance half-moved.
      await db.transaction(async sql => {
        const old = await loadTransfer(sql, id);
        await applyToBalances(sql, old, -1);
        await applyToBalances(sql, input, 1);
        await sql.execute(
          `UPDATE transfers
           SET from_account_id = ?, to_account_id = ?, amount_paise = ?, note = ?, occurred_at = ?
           WHERE id = ?`,
          [
            input.fromAccountId,
            input.toAccountId,
            input.amount,
            note,
            input.occurredAt,
            id,
          ],
        );
        updated = {
          ...old,
          fromAccountId: input.fromAccountId,
          toAccountId: input.toAccountId,
          amount: input.amount,
          occurredAt: input.occurredAt,
          note,
        };
      });
      return updated as Transfer;
    },

    async deleteTransfer(id) {
      const db = await getDb();
      await db.transaction(async sql => {
        const old = await loadTransfer(sql, id);
        await applyToBalances(sql, old, -1);
        await sql.execute('DELETE FROM transfers WHERE id = ?', [id]);
      });
    },
  };
}
