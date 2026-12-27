import { MAX_ENTRY_PAISE } from '../../core/money';
import type { AccountKind } from '../../core/types';
import { migrate } from '../db/migrations';
import type { SqlDatabase } from '../db/SqlDatabase';
import { insertAccount } from '../repositories/rows';
import {
  createTransferRepository,
  type NewTransfer,
} from '../repositories/transferRepository';
import { createNodeSqliteDatabase } from '../testing/nodeSqliteDatabase';

const NOW = '2026-12-15T08:30:00Z';

// Synthetic accounts only.
const START: Record<string, [AccountKind, number]> = {
  bank: ['bank', 50_000_00],
  cash: ['cash', 1_000_00],
  wallet: ['wallet', 200_00],
  card: ['credit_card', 12_000_00],
};

/** Wraps a database so one statement fails, to prove writes roll back. */
function failingOn(db: SqlDatabase, pattern: RegExp): SqlDatabase {
  return {
    execute: db.execute,
    transaction: fn =>
      db.transaction(tx =>
        fn({
          execute: (query, params) => {
            if (pattern.test(query)) {
              throw new Error('simulated failure');
            }
            return tx.execute(query, params);
          },
        }),
      ),
  };
}

async function setup() {
  const db: SqlDatabase = createNodeSqliteDatabase();
  await db.execute('PRAGMA foreign_keys = ON');
  await migrate(db);
  for (const [id, [kind, balance]] of Object.entries(START)) {
    await insertAccount(db, {
      id,
      name: `Test ${id[0].toUpperCase()}${id.slice(1)}`,
      kind,
      currency: 'INR',
      balance,
    });
  }
  const repo = createTransferRepository(
    async () => db,
    () => NOW,
  );
  const balances = async () =>
    Object.fromEntries(
      (
        await db.execute('SELECT id, balance_paise FROM accounts ORDER BY id')
      ).rows.map(r => [r.id, Number(r.balance_paise)]),
    );
  const count = async () =>
    Number((await db.execute('SELECT COUNT(*) AS n FROM transfers')).rows[0].n);
  return { db, repo, balances, count };
}

const initial = Object.fromEntries(
  Object.entries(START).map(([id, [, balance]]) => [id, balance]),
);

const move = (
  fromAccountId: string,
  toAccountId: string,
  amount: number,
  extra: Partial<NewTransfer> = {},
): NewTransfer => ({
  fromAccountId,
  toAccountId,
  amount,
  occurredAt: '2026-12-15T06:00:00Z',
  ...extra,
});

describe('transferRepository: add', () => {
  it('ATM withdrawal moves money from the bank to cash, atomically', async () => {
    const { repo, balances } = await setup();
    const saved = await repo.addTransfer(
      move('bank', 'cash', 2_000_00, { note: '  ATM  ' }),
    );
    expect(saved).toMatchObject({
      kind: 'transfer',
      fromAccountId: 'bank',
      toAccountId: 'cash',
      amount: 2_000_00,
      currency: 'INR',
      note: 'ATM',
    });
    expect(await balances()).toEqual({
      ...initial,
      bank: 48_000_00,
      cash: 3_000_00,
    });
  });

  it('paying the card bill lowers both the bank balance and the amount owed', async () => {
    const { repo, balances } = await setup();
    await repo.addTransfer(move('bank', 'card', 12_000_00));
    expect(await balances()).toEqual({
      ...initial,
      bank: 38_000_00,
      card: 0,
    });
  });

  it('a card-funded wallet top-up raises the amount owed', async () => {
    const { repo, balances } = await setup();
    await repo.addTransfer(move('card', 'wallet', 500_00));
    expect(await balances()).toEqual({
      ...initial,
      card: 12_500_00,
      wallet: 700_00,
    });
  });

  it('stores an empty note as NULL', async () => {
    const { db, repo } = await setup();
    await repo.addTransfer(move('bank', 'cash', 100, { note: '   ' }));
    expect((await db.execute('SELECT note FROM transfers')).rows[0].note).toBe(
      null,
    );
  });

  it.each<[string, NewTransfer]>([
    ['the same account', move('bank', 'bank', 100)],
    ['₹0', move('bank', 'cash', 0)],
    ['a negative amount', move('bank', 'cash', -100)],
    ['a fractional paisa', move('bank', 'cash', 1.5)],
    ['more than ₹1 crore', move('bank', 'cash', MAX_ENTRY_PAISE + 1)],
    ['an unknown from account', move('nope', 'cash', 100)],
    ['an unknown to account', move('bank', 'nope', 100)],
    [
      'an account number in the note',
      move('bank', 'cash', 100, { note: '123456789012' }),
    ],
    ['an invalid date', move('bank', 'cash', 100, { occurredAt: 'yesterday' })],
  ])('rejects %s and changes nothing', async (_label, input) => {
    const { repo, balances, count } = await setup();
    await expect(repo.addTransfer(input)).rejects.toThrow();
    expect(await balances()).toEqual(initial);
    expect(await count()).toBe(0);
  });

  it('accepts exactly ₹1 crore', async () => {
    const { repo, balances } = await setup();
    await repo.addTransfer(move('card', 'bank', MAX_ENTRY_PAISE));
    expect((await balances()).card).toBe(12_000_00 + MAX_ENTRY_PAISE);
  });

  it('rolls both balances back when the insert fails', async () => {
    const { db, balances, count } = await setup();
    const repo = createTransferRepository(
      async () => failingOn(db, /INSERT INTO transfers/),
      () => NOW,
    );
    await expect(
      repo.addTransfer(move('bank', 'cash', 500_00)),
    ).rejects.toThrow('simulated failure');
    expect(await balances()).toEqual(initial);
    expect(await count()).toBe(0);
  });

  it('the database itself refuses a same-account or non-positive transfer', async () => {
    const { db } = await setup();
    const insert = (from: string, to: string, amount: number) =>
      db.execute(
        `INSERT INTO transfers (id, from_account_id, to_account_id, amount_paise, currency, occurred_at, created_at)
         VALUES (?, ?, ?, ?, 'INR', ?, ?)`,
        [`t-${from}-${to}-${amount}`, from, to, amount, NOW, NOW],
      );
    await expect(insert('bank', 'bank', 100)).rejects.toThrow();
    await expect(insert('bank', 'cash', 0)).rejects.toThrow();
    await expect(insert('bank', 'nope', 100)).rejects.toThrow(); // foreign key
  });
});

describe('transferRepository: list and get', () => {
  it('lists newest first with both account names', async () => {
    const { repo } = await setup();
    await repo.addTransfer(
      move('bank', 'cash', 100, { occurredAt: '2026-12-01T05:00:00Z' }),
    );
    const newer = await repo.addTransfer(
      move('bank', 'card', 200, { occurredAt: '2026-12-10T05:00:00Z' }),
    );
    const list = await repo.listTransfers();
    expect(list.map(t => [t.fromName, t.toName, t.amount])).toEqual([
      ['Test Bank', 'Test Card', 200],
      ['Test Bank', 'Test Cash', 100],
    ]);
    expect(await repo.getTransfer(newer.id)).toEqual(newer);
    await expect(repo.getTransfer('missing')).rejects.toThrow(
      'Unknown transfer',
    );
  });

  it('refuses a corrupt row instead of trusting it', async () => {
    const { db, repo } = await setup();
    await db.execute(
      `INSERT INTO transfers (id, from_account_id, to_account_id, amount_paise, currency, occurred_at, created_at)
       VALUES ('bad', 'bank', 'cash', 100, 'INR', 'not a date', ?)`,
      [NOW],
    );
    await expect(repo.listTransfers()).rejects.toThrow('Invalid occurred_at');
  });

  it('lists accounts by name for the form', async () => {
    const { repo } = await setup();
    expect((await repo.listAccounts()).map(a => a.name)).toEqual([
      'Test Bank',
      'Test Card',
      'Test Cash',
      'Test Wallet',
    ]);
  });
});

describe('transferRepository: update', () => {
  it('changing the amount moves only the difference', async () => {
    const { repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'cash', 1_000_00));
    const updated = await repo.updateTransfer(
      t.id,
      move('bank', 'cash', 1_500_50),
    );
    expect(updated.amount).toBe(1_500_50);
    expect(await balances()).toEqual({
      ...initial,
      bank: 50_000_00 - 1_500_50,
      cash: 1_000_00 + 1_500_50,
    });
  });

  it('changing both accounts reverses the old ones exactly', async () => {
    const { repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'cash', 1_000_00));
    // Was an ATM withdrawal; actually it was paying the card from the wallet.
    await repo.updateTransfer(
      t.id,
      move('wallet', 'card', 150_00, { note: 'Card bill' }),
    );
    expect(await balances()).toEqual({
      ...initial,
      wallet: 50_00,
      card: 11_850_00,
    });
    expect(await repo.getTransfer(t.id)).toMatchObject({
      fromAccountId: 'wallet',
      toAccountId: 'card',
      note: 'Card bill',
    });
  });

  it('swapping direction (card ↔ bank) is exact', async () => {
    const { repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'card', 2_000_00));
    await repo.updateTransfer(t.id, move('card', 'bank', 2_000_00));
    expect(await balances()).toEqual({
      ...initial,
      bank: 52_000_00,
      card: 14_000_00,
    });
  });

  it('a failed update leaves the old transfer and balances intact', async () => {
    const { db, repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'cash', 1_000_00));
    const after = await balances();

    // Fails inside the transaction, after the old effect was reversed.
    await expect(
      repo.updateTransfer(t.id, move('bank', 'nope', 500_00)),
    ).rejects.toThrow('Unknown account');
    expect(await balances()).toEqual(after);

    const failing = createTransferRepository(
      async () => failingOn(db, /UPDATE transfers/),
      () => NOW,
    );
    await expect(
      failing.updateTransfer(t.id, move('wallet', 'card', 100_00)),
    ).rejects.toThrow('simulated failure');
    expect(await balances()).toEqual(after);
    expect(await repo.getTransfer(t.id)).toEqual(t);
  });

  it('rejects an invalid update before touching anything', async () => {
    const { repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'cash', 1_000_00));
    const after = await balances();
    await expect(
      repo.updateTransfer(t.id, move('cash', 'cash', 1)),
    ).rejects.toThrow('different accounts');
    await expect(
      repo.updateTransfer('missing', move('bank', 'cash', 1)),
    ).rejects.toThrow('Unknown transfer');
    expect(await balances()).toEqual(after);
  });
});

describe('transferRepository: delete', () => {
  it('gives both balances back exactly', async () => {
    const { repo, balances, count } = await setup();
    const t = await repo.addTransfer(move('bank', 'card', 4_321_09));
    await repo.deleteTransfer(t.id);
    expect(await balances()).toEqual(initial);
    expect(await count()).toBe(0);
    await expect(repo.deleteTransfer(t.id)).rejects.toThrow('Unknown transfer');
  });

  it('rolls back when the delete fails', async () => {
    const { db, repo, balances } = await setup();
    const t = await repo.addTransfer(move('bank', 'cash', 1_000_00));
    const after = await balances();
    const failing = createTransferRepository(
      async () => failingOn(db, /DELETE FROM transfers/),
      () => NOW,
    );
    await expect(failing.deleteTransfer(t.id)).rejects.toThrow();
    expect(await balances()).toEqual(after);
    expect(await repo.getTransfer(t.id)).toEqual(t);
  });

  it('any mix of adds, edits and deletes, all undone, restores every balance', async () => {
    const { repo, balances } = await setup();
    const ids = Object.keys(START);
    // Deterministic pseudo-random sequence, so a failure is reproducible.
    let seed = 7;
    const next = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2 ** 31;
      return seed % n;
    };
    const randomMove = () => {
      const from = ids[next(ids.length)];
      const others = ids.filter(id => id !== from);
      return move(from, others[next(others.length)], 1 + next(5_000_00));
    };
    const live: string[] = [];
    for (let i = 0; i < 60; i++) {
      const op = next(3);
      if (op === 0 || live.length === 0) {
        live.push((await repo.addTransfer(randomMove())).id);
      } else if (op === 1) {
        await repo.updateTransfer(live[next(live.length)], randomMove());
      } else {
        const [gone] = live.splice(next(live.length), 1);
        await repo.deleteTransfer(gone);
      }
    }
    for (const id of live) {
      await repo.deleteTransfer(id);
    }
    expect(await balances()).toEqual(initial);
  });
});
