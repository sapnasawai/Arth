import { MAX_ENTRY_PAISE } from '../money';
import { summariseBalances } from '../summaries';
import {
  applyTransfer,
  assertValidTransfer,
  balanceDelta,
  cardToPay,
  looksLikeCardBillPayment,
  normaliseTransferNote,
  transferEffects,
  transferNoteProblem,
  transferProblem,
  transferWarnings,
  type TransferInput,
} from '../transfers';
import type { Account, AccountKind } from '../types';

// Synthetic accounts only.
const account = (id: string, kind: AccountKind, balance: number): Account => ({
  id,
  name: `Test ${id}`,
  kind,
  currency: 'INR',
  balance,
});

const ACCOUNTS: Account[] = [
  account('bank', 'bank', 50_000_00),
  account('cash', 'cash', 1_000_00),
  account('wallet', 'wallet', 200_00),
  account('card', 'credit_card', 12_000_00),
  account('card2', 'credit_card', 3_000_00),
];

const move = (
  fromAccountId: string,
  toAccountId: string,
  amount: number,
  note?: string,
): TransferInput => ({ fromAccountId, toAccountId, amount, note });

const balances = (accounts: Account[]) =>
  Object.fromEntries(accounts.map(a => [a.id, a.balance]));

describe('balanceDelta', () => {
  it.each<[AccountKind, 'out' | 'in', number]>([
    ['bank', 'out', -500],
    ['bank', 'in', 500],
    ['cash', 'out', -500],
    ['cash', 'in', 500],
    ['wallet', 'out', -500],
    ['wallet', 'in', 500],
    // A card's balance is what's owed: paying it lowers that, drawing on it raises it.
    ['credit_card', 'out', 500],
    ['credit_card', 'in', -500],
  ])('%s money %s moves the balance by %p', (kind, direction, expected) => {
    expect(balanceDelta(kind, direction, 500)).toBe(expected);
  });

  it('rejects a fractional amount', () => {
    expect(() => balanceDelta('bank', 'out', 10.5)).toThrow();
  });
});

describe('transferEffects', () => {
  it('reverses exactly with sign -1', () => {
    const from = { id: 'bank', kind: 'bank' as const };
    const to = { id: 'card', kind: 'credit_card' as const };
    expect(transferEffects(from, to, 1_234_56)).toEqual([
      { accountId: 'bank', delta: -1_234_56 },
      { accountId: 'card', delta: -1_234_56 },
    ]);
    expect(transferEffects(from, to, 1_234_56, -1)).toEqual([
      { accountId: 'bank', delta: 1_234_56 },
      { accountId: 'card', delta: 1_234_56 },
    ]);
  });
});

describe('applyTransfer: what Home shows', () => {
  const before = summariseBalances(ACCOUNTS);

  it('ATM withdrawal (bank → cash): available and card due unchanged', () => {
    const after = applyTransfer(ACCOUNTS, move('bank', 'cash', 2_000_00));
    expect(balances(after)).toMatchObject({ bank: 48_000_00, cash: 3_000_00 });
    expect(summariseBalances(after)).toEqual(before);
  });

  it('wallet top-up (bank → wallet): available unchanged', () => {
    const after = applyTransfer(ACCOUNTS, move('bank', 'wallet', 500_00));
    expect(balances(after)).toMatchObject({ bank: 49_500_00, wallet: 700_00 });
    expect(summariseBalances(after)).toEqual(before);
  });

  it('paying the card bill (bank → card): available and card due both fall', () => {
    const after = applyTransfer(ACCOUNTS, move('bank', 'card', 12_000_00));
    expect(balances(after)).toMatchObject({ bank: 38_000_00, card: 0 });
    expect(summariseBalances(after)).toEqual({
      available: before.available - 12_000_00,
      creditCardDue: before.creditCardDue - 12_000_00,
      creditCardCredit: 0,
    });
  });

  it('a part payment lowers the due by exactly that amount', () => {
    const after = applyTransfer(ACCOUNTS, move('cash', 'card', 999_99));
    expect(balances(after)).toMatchObject({
      cash: 1_000_00 - 999_99,
      card: 12_000_00 - 999_99,
    });
  });

  it('card → wallet top-up (or cash advance): available and card due both rise', () => {
    const after = applyTransfer(ACCOUNTS, move('card', 'wallet', 1_000_00));
    expect(balances(after)).toMatchObject({
      card: 13_000_00,
      wallet: 1_200_00,
    });
    expect(summariseBalances(after)).toEqual({
      available: before.available + 1_000_00,
      creditCardDue: before.creditCardDue + 1_000_00,
      creditCardCredit: 0,
    });
  });

  it('card → card (balance transfer): total due unchanged, moves between cards', () => {
    const after = applyTransfer(ACCOUNTS, move('card2', 'card', 3_000_00));
    expect(balances(after)).toMatchObject({ card2: 6_000_00, card: 9_000_00 });
    expect(summariseBalances(after)).toEqual(before);
  });

  it('cash → bank deposit and wallet → bank: available unchanged', () => {
    const a = applyTransfer(ACCOUNTS, move('cash', 'bank', 1_000_00));
    expect(balances(a)).toMatchObject({ cash: 0, bank: 51_000_00 });
    const b = applyTransfer(ACCOUNTS, move('wallet', 'bank', 200_00));
    expect(summariseBalances(a)).toEqual(before);
    expect(summariseBalances(b)).toEqual(before);
  });

  it('overpaying a card leaves a credit (negative amount owed)', () => {
    const after = applyTransfer(ACCOUNTS, move('bank', 'card2', 3_500_00));
    expect(balances(after).card2).toBe(-500_00);
    // The credit is shown apart and doesn't hide the other card's due.
    expect(summariseBalances(after)).toMatchObject({
      creditCardDue: 12_000_00,
      creditCardCredit: 500_00,
    });
  });

  it('moving more than a balance holds is allowed (balances are estimates)', () => {
    const after = applyTransfer(ACCOUNTS, move('wallet', 'cash', 300_00));
    expect(balances(after).wallet).toBe(-100_00);
  });

  it('applying then reversing restores every balance exactly', () => {
    const input = move('card', 'bank', 7_777_77);
    const there = applyTransfer(ACCOUNTS, input);
    expect(applyTransfer(there, input, -1)).toEqual(ACCOUNTS);
  });

  it('leaves other accounts untouched and does not mutate its input', () => {
    const copy = ACCOUNTS.map(a => ({ ...a }));
    const after = applyTransfer(ACCOUNTS, move('bank', 'cash', 1));
    expect(ACCOUNTS).toEqual(copy);
    expect(after.find(a => a.id === 'card')).toBe(ACCOUNTS[3]);
  });
});

describe('transferProblem', () => {
  const ids = new Set(ACCOUNTS.map(a => a.id));

  it('accepts a valid transfer, including exactly ₹1 crore and 1 paisa', () => {
    expect(transferProblem(move('bank', 'cash', 1), ids)).toBeNull();
    expect(
      transferProblem(move('bank', 'cash', MAX_ENTRY_PAISE), ids),
    ).toBeNull();
  });

  it.each<[string, TransferInput, string]>([
    ['same account', move('bank', 'bank', 100), 'same_account'],
    ['₹0', move('bank', 'cash', 0), 'not_positive'],
    ['a negative amount', move('bank', 'cash', -100), 'not_positive'],
    ['a fraction of a paisa', move('bank', 'cash', 10.5), 'not_positive'],
    ['NaN', move('bank', 'cash', Number.NaN), 'not_positive'],
    ['over ₹1 crore', move('bank', 'cash', MAX_ENTRY_PAISE + 1), 'too_large'],
    ['an unknown from account', move('nope', 'cash', 100), 'unknown_account'],
    ['an unknown to account', move('bank', 'nope', 100), 'unknown_account'],
    [
      'a note that is too long',
      move('bank', 'cash', 100, 'x'.repeat(61)),
      'note_too_long',
    ],
    [
      'a note holding an account number',
      move('bank', 'cash', 100, 'To 1234 5678 9012'),
      'note_account_number',
    ],
  ])('rejects %s', (_label, input, problem) => {
    expect(transferProblem(input, ids)).toBe(problem);
    expect(() => assertValidTransfer(input, ids)).toThrow(RangeError);
    if (problem !== 'unknown_account') {
      expect(() => applyTransfer(ACCOUNTS, input)).toThrow(RangeError);
    }
  });

  it('skips the existence check when no account list is given', () => {
    expect(transferProblem(move('x', 'y', 100), null)).toBeNull();
  });
});

describe('transfer notes', () => {
  it('trims and treats blank as no note', () => {
    expect(normaliseTransferNote('  ATM  ')).toBe('ATM');
    expect(normaliseTransferNote('   ')).toBeNull();
    expect(normaliseTransferNote(undefined)).toBeNull();
    expect(transferNoteProblem('   ')).toBeNull();
  });

  it('allows masked numbers and exactly 60 characters', () => {
    expect(transferNoteProblem('Card ••0000 bill')).toBeNull();
    expect(transferNoteProblem(` ${'x'.repeat(60)} `)).toBeNull();
  });
});

describe('transferWarnings', () => {
  const byId = (id: string) => ACCOUNTS.find(a => a.id === id);

  it('warns when moving more than an asset account holds', () => {
    expect(transferWarnings(byId('wallet'), byId('cash'), 200_01)).toEqual([
      { kind: 'exceeds_balance', available: 200_00 },
    ]);
    expect(transferWarnings(byId('wallet'), byId('cash'), 200_00)).toEqual([]);
  });

  it('warns when paying a card more than is owed', () => {
    expect(transferWarnings(byId('bank'), byId('card2'), 3_000_01)).toEqual([
      { kind: 'exceeds_card_due', due: 3_000_00 },
    ]);
  });

  it('never warns about a card as the source, or with no amount', () => {
    expect(transferWarnings(byId('card'), byId('cash'), 99_000_00)).toEqual([]);
    expect(transferWarnings(byId('wallet'), byId('cash'), null)).toEqual([]);
  });
});

describe('cardToPay', () => {
  it('picks the card that owes the most', () => {
    expect(cardToPay(ACCOUNTS)?.id).toBe('card');
  });

  it('ignores cards with nothing owed, or a credit', () => {
    expect(
      cardToPay([
        account('a', 'credit_card', 0),
        account('b', 'credit_card', -5),
      ]),
    ).toBeNull();
    expect(cardToPay([account('bank', 'bank', 100)])).toBeNull();
  });

  it('breaks ties by name', () => {
    expect(
      cardToPay([
        account('z', 'credit_card', 100),
        account('a', 'credit_card', 100),
      ])?.id,
    ).toBe('a');
  });
});

describe('looksLikeCardBillPayment', () => {
  it.each([
    'Test Bank card bill',
    'CREDIT CARD',
    'Card payment',
    'credit card bill Dec',
  ])('flags %p', text => expect(looksLikeCardBillPayment(text)).toBe(true));
  it.each(['Test Cafe', 'Card shop', 'Rent', 'Gift card'])('ignores %p', text =>
    expect(looksLikeCardBillPayment(text)).toBe(false),
  );
});

describe('cardToPay and Home agree', () => {
  it('a card in credit is never picked and never hides another card’s due', () => {
    const accounts = [
      account('a', 'credit_card', 2_000_00),
      account('b', 'credit_card', -3_000_00),
    ];
    expect(cardToPay(accounts)?.id).toBe('a');
    expect(summariseBalances(accounts).creditCardDue).toBe(2_000_00);
  });
});
