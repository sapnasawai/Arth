/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { AccessibilityInfo, Switch, Text } from 'react-native';
import type { CategoryRule } from '../../../core/categoryRules';
import type { PendingCapture } from '../../../data/repositories/captureRepository';
import type { QuickAddDefaults } from '../../../data/repositories/transactionRepository';
import { ThemeProvider } from '../../../ui';
import { CaptureCard } from '../components/CaptureCard';
import { CaptureSetupView } from '../screens/CaptureSetupScreen';
import { ReviewCapturesView } from '../screens/ReviewCapturesScreen';

// Synthetic captures only.
const CAPTURE: PendingCapture = {
  id: 'c1',
  sourceApp: 'Google Pay',
  amount: 1_250_50,
  payee: 'Test Grocer',
  postedAt: '2026-12-25T07:55:00.000Z',
  possibleDuplicate: null,
};

const DEFAULTS: QuickAddDefaults = {
  accounts: [
    { id: 'cash', name: 'Cash', kind: 'cash', currency: 'INR', balance: 0 },
    { id: 'bank', name: 'Savings', kind: 'bank', currency: 'INR', balance: 0 },
  ],
  categoryId: 'groceries',
  accountId: 'bank',
};

async function mount(element: React.ReactElement) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">{element}</ThemeProvider>,
    );
  });
  const byTestId = (id: string) =>
    r.root.find(
      n => n.props.testID === id && typeof n.props.onPress === 'function',
    );
  const press = (node: ReactTestRenderer.ReactTestInstance) =>
    ReactTestRenderer.act(async () => node.props.onPress());
  const chip = (label: string) =>
    r.root.find(
      n =>
        n.props.accessibilityRole === 'radio' &&
        n.props.accessibilityLabel === label &&
        n.props.onPress,
    );
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  return { r, byTestId, press, chip, text };
}

describe('CaptureSetupView', () => {
  it('discloses what is read, kept and where it goes before asking', async () => {
    const onAllow = jest.fn();
    const onClose = jest.fn();
    const { text, byTestId, press } = await mount(
      <CaptureSetupView granted={false} onAllow={onAllow} onClose={onClose} />,
    );
    expect(text()).toContain('Google Pay, PhonePe, Paytm and BHIM');
    expect(text()).toContain('never saved');
    expect(text()).toContain('on this phone only');
    expect(text()).toContain(
      'Android will warn that Arth can read all notifications',
    );

    await press(byTestId('capture-allow'));
    expect(onAllow).toHaveBeenCalledTimes(1);
    await press(byTestId('capture-not-now'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('confirms once access has been granted', async () => {
    const { text } = await mount(
      <CaptureSetupView granted onAllow={jest.fn()} onClose={jest.fn()} />,
    );
    expect(text()).toContain('Automatic capture is on');
  });
});

function fakeCaptures(pending: PendingCapture[]) {
  let list = [...pending];
  return {
    listPending: jest.fn(async () => list),
    confirm: jest.fn(async (id: string) => {
      list = list.filter(c => c.id !== id);
    }),
    dismiss: jest.fn(async (id: string) => {
      list = list.filter(c => c.id !== id);
    }),
  };
}
const transactions = { getQuickAddDefaults: jest.fn(async () => DEFAULTS) };

describe('ReviewCapturesView', () => {
  it('shows the exact amount, payee, app and IST time, preselecting defaults', async () => {
    const { text, chip } = await mount(
      <ReviewCapturesView
        captures={fakeCaptures([CAPTURE])}
        transactions={transactions}
      />,
    );
    expect(text()).toContain('₹1,250.50');
    expect(text()).toContain('Test Grocer');
    expect(text()).toContain('via Google Pay · 25 Dec, 1:25 pm');
    expect(text()).toContain("don't count in your spending until you add them");
    expect(chip('Groceries').props.accessibilityState.selected).toBe(true);
    expect(chip('Savings').props.accessibilityState.selected).toBe(true);
  });

  it('adds a capture with the chosen category and account, using the payee as merchant', async () => {
    const captures = fakeCaptures([CAPTURE]);
    const onChanged = jest.fn();
    const { press, chip, byTestId, text } = await mount(
      <ReviewCapturesView
        captures={captures}
        transactions={transactions}
        onChanged={onChanged}
      />,
    );
    await press(chip('Food & dining'));
    await press(chip('Cash'));
    await press(byTestId('confirm-c1'));
    expect(captures.confirm).toHaveBeenCalledWith('c1', {
      categoryId: 'food',
      accountId: 'cash',
      merchant: 'Test Grocer',
    });
    expect(onChanged).toHaveBeenCalled();
    expect(text()).toContain('All caught up');
  });

  it('names a payee-less spend after its category', async () => {
    const captures = fakeCaptures([{ ...CAPTURE, payee: null }]);
    const { press, byTestId, text } = await mount(
      <ReviewCapturesView captures={captures} transactions={transactions} />,
    );
    expect(text()).toContain('Unknown payee');
    await press(byTestId('confirm-c1'));
    expect(captures.confirm).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ merchant: 'Groceries' }),
    );
  });

  it('dismisses a capture that is not a spend', async () => {
    const captures = fakeCaptures([CAPTURE]);
    const { press, byTestId } = await mount(
      <ReviewCapturesView captures={captures} transactions={transactions} />,
    );
    await press(byTestId('dismiss-c1'));
    expect(captures.dismiss).toHaveBeenCalledWith('c1');
    expect(captures.confirm).not.toHaveBeenCalled();
  });

  it('warns about possible duplicates without merging anything', async () => {
    const { text } = await mount(
      <ReviewCapturesView
        captures={fakeCaptures([
          { ...CAPTURE, possibleDuplicate: { kind: 'transaction', id: 't1' } },
          {
            ...CAPTURE,
            id: 'c2',
            possibleDuplicate: { kind: 'capture', id: 'c1' },
          },
        ])}
        transactions={transactions}
      />,
    );
    expect(text()).toContain('already logged this spend yourself');
    expect(text()).toContain('came in moments apart');
  });

  it('keeps the capture and says so when saving fails', async () => {
    const captures = fakeCaptures([CAPTURE]);
    captures.confirm.mockRejectedValueOnce(new Error('db'));
    const { press, byTestId, text } = await mount(
      <ReviewCapturesView captures={captures} transactions={transactions} />,
    );
    await press(byTestId('confirm-c1'));
    expect(text()).toContain("Couldn't save");
    expect(text()).toContain('Test Grocer');
  });

  it('says what happened when a card leaves the list', async () => {
    const spoken = jest
      .spyOn(AccessibilityInfo, 'announceForAccessibility')
      .mockImplementation(() => {});
    // React Native's jest setup already mocks this; drop earlier tests' calls.
    spoken.mockClear();
    const captures = fakeCaptures([CAPTURE, { ...CAPTURE, id: 'c2' }]);
    const { press, byTestId } = await mount(
      <ReviewCapturesView captures={captures} transactions={transactions} />,
    );
    await press(byTestId('confirm-c1'));
    expect(spoken).toHaveBeenCalledWith('Added ₹1,250.50');
    await press(byTestId('dismiss-c2'));
    expect(spoken).toHaveBeenCalledWith('Dismissed');
    spoken.mockRestore();
  });

  it('offers to try again when the list cannot load', async () => {
    const captures = fakeCaptures([CAPTURE]);
    captures.listPending.mockRejectedValueOnce(new Error('db'));
    const { press, byTestId, text } = await mount(
      <ReviewCapturesView captures={captures} transactions={transactions} />,
    );
    expect(text()).toContain("Couldn't load captured payments");
    await press(byTestId('review-retry'));
    expect(text()).toContain('Test Grocer');
  });
});

describe('ReviewCapturesView with category rules', () => {
  const RULES: CategoryRule[] = [
    {
      merchantKey: 'test grocer',
      merchantName: 'Test Grocer',
      categoryId: 'health',
    },
  ];
  function fakeRules(rules: CategoryRule[] = RULES) {
    return {
      listRules: jest.fn(async () => rules),
      upsertRule: jest.fn(async (merchant: string, categoryId) => ({
        merchantKey: merchant.toLowerCase(),
        merchantName: merchant,
        categoryId,
      })),
    };
  }

  it('suggests the rule’s category over the default, visibly', async () => {
    const { chip, text } = await mount(
      <ReviewCapturesView
        captures={fakeCaptures([CAPTURE])}
        transactions={transactions}
        rules={fakeRules()}
      />,
    );
    expect(chip('Health').props.accessibilityState.selected).toBe(true);
    expect(text()).toContain('Matches your rule for this payee.');
  });

  it('saves a rule only when the user switches "Always use" on', async () => {
    const captures = fakeCaptures([CAPTURE, { ...CAPTURE, id: 'c2' }]);
    const rules = fakeRules([]);
    const { r, press, byTestId, text } = await mount(
      <ReviewCapturesView
        captures={captures}
        transactions={transactions}
        rules={rules}
      />,
    );
    expect(text()).toContain('Always use Groceries for “Test Grocer”');
    // c1 confirmed with the toggle left off: no rule.
    await press(byTestId('confirm-c1'));
    expect(rules.upsertRule).not.toHaveBeenCalled();

    const toggle = r.root.findAllByType(Switch)[0];
    expect(toggle.props.value).toBe(false);
    await ReactTestRenderer.act(async () => toggle.props.onValueChange(true));
    await press(byTestId('confirm-c2'));
    expect(rules.upsertRule).toHaveBeenCalledWith('Test Grocer', 'groceries');
    expect(captures.confirm).toHaveBeenLastCalledWith(
      'c2',
      expect.objectContaining({ categoryId: 'groceries' }),
    );
  });

  it('offers no rule for a payee-less capture', async () => {
    const { r } = await mount(
      <ReviewCapturesView
        captures={fakeCaptures([{ ...CAPTURE, payee: null }])}
        transactions={transactions}
        rules={fakeRules([])}
      />,
    );
    expect(r.root.findAllByType(Switch)).toHaveLength(0);
  });
});

describe('CaptureCard rule caption', () => {
  it('follows the current rules, not the ones it started with', async () => {
    const card = (rules: CategoryRule[]) => (
      <ThemeProvider scheme="light">
        <CaptureCard
          capture={CAPTURE}
          accounts={DEFAULTS.accounts}
          defaultCategory="groceries"
          defaultAccountId="bank"
          rules={rules}
          busy={false}
          onConfirm={jest.fn()}
          onDismiss={jest.fn()}
        />
      </ThemeProvider>
    );
    const health: CategoryRule = {
      merchantKey: 'test grocer',
      merchantName: 'Test Grocer',
      categoryId: 'health',
    };
    let r!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      r = ReactTestRenderer.create(card([health]));
    });
    const caption = () =>
      r.root.findAll(
        n => n.props.testID === 'rule-applied-c1' && typeof n.type === 'string',
      );
    expect(caption()).toHaveLength(1);

    // The rule changed elsewhere: the pick stays, but no longer claims a rule.
    await ReactTestRenderer.act(async () => {
      r.update(card([{ ...health, categoryId: 'food' }]));
    });
    expect(caption()).toHaveLength(0);
  });
});
