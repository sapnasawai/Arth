/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { AppState, StyleSheet, Text } from 'react-native';
import { ThemeProvider } from '../../../ui';
import type {
  DashboardData,
  DashboardRepository,
} from '../api/DashboardRepository';
import type { Transaction } from '../../../core/types';
import { RecentTransactionsCard } from '../components/RecentTransactionsCard';
import { buildMockDashboardData } from '../mocks/mockDashboardData';
import { DashboardView } from '../screens/DashboardScreen';

// 12 Dec 2026, 14:00 IST.
const NOW = '2026-12-12T08:30:00Z';
const getNow = () => NOW;

async function renderDashboard(repository: DashboardRepository) {
  const onSeeAll = jest.fn();
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <DashboardView
          repository={repository}
          getNow={getNow}
          onSeeAllTransactions={onSeeAll}
        />
      </ThemeProvider>,
    );
  });
  return { renderer, onSeeAll };
}

const allText = (renderer: ReactTestRenderer.ReactTestRenderer) =>
  renderer.root
    .findAllByType(Text)
    .map(node => [node.props.children].flat().join(''))
    .join('\n');

const byTestId = (renderer: ReactTestRenderer.ReactTestRenderer, id: string) =>
  renderer.root.find(
    node =>
      node.props.testID === id && typeof node.props.onPress === 'function',
  );

const resolved: DashboardRepository = {
  getDashboardData: () => Promise.resolve(buildMockDashboardData(NOW)),
};

describe('DashboardView', () => {
  it('shows every section with Indian-formatted amounts', async () => {
    const { renderer } = await renderDashboard(resolved);
    const text = allText(renderer);

    for (const heading of [
      'Saturday, 12 Dec',
      'Left today',
      'Refills at midnight',
      'Spent this month',
      'Balance',
      'Recent transactions',
    ]) {
      expect(text).toContain(heading);
    }
    // Charts moved to the monthly summary; Home stays on today.
    expect(text).not.toContain('Spending by category');
    expect(text).not.toContain('Monthly spending');
    // One way to the summary, not two links one under the other.
    expect(text).toContain('Monthly summary ›');
    expect(text).not.toContain('See analytics');
    // Mock balances: ₹1,12,480 + ₹3,200 + ₹1,850.
    expect(text).toContain('₹1,17,530');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('shows card credit, not a due, when the only card is overpaid', async () => {
    const data = buildMockDashboardData(NOW);
    const overpaid: DashboardRepository = {
      getDashboardData: async () => ({
        ...data,
        accounts: data.accounts.map(a =>
          a.kind === 'credit_card' ? { ...a, balance: -750_00 } : a,
        ),
      }),
    };
    const { renderer } = await renderDashboard(overpaid);
    expect(allText(renderer)).toContain('Card credit');
    expect(allText(renderer)).not.toContain('Card due');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('masks every amount when "Hide amounts" is on', async () => {
    const { renderer } = await renderDashboard(resolved);
    await ReactTestRenderer.act(async () => {
      byTestId(renderer, 'toggle-amounts').props.onPress();
    });
    const text = allText(renderer);

    expect(text).toContain('Show amounts');
    // The spoken name matches the visible text (WCAG 2.5.3).
    const toggle = renderer.root.find(
      n => n.props.testID === 'toggle-amounts' && n.props.onPress,
    );
    expect(toggle.props.accessibilityRole).toBe('button');
    expect(toggle.props.accessibilityLabel).toBe('Show amounts');
    expect(text).not.toMatch(/₹\d/);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('shows an error with a working retry', async () => {
    const getDashboardData = jest
      .fn<Promise<DashboardData>, []>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue(buildMockDashboardData(NOW));
    const { renderer } = await renderDashboard({ getDashboardData });
    expect(allText(renderer)).toContain("Couldn't load your dashboard");

    await ReactTestRenderer.act(async () => {
      byTestId(renderer, 'dashboard-retry').props.onPress();
    });
    expect(allText(renderer)).toContain('Left today');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('re-reads data quietly when refreshKey changes', async () => {
    const getDashboardData = jest.fn(async () => buildMockDashboardData(NOW));
    const repository = { getDashboardData };
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    const view = (refreshKey: number) => (
      <ThemeProvider scheme="light">
        <DashboardView
          repository={repository}
          getNow={getNow}
          onSeeAllTransactions={jest.fn()}
          refreshKey={refreshKey}
        />
      </ThemeProvider>
    );
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(view(0));
    });
    await ReactTestRenderer.act(async () => renderer.update(view(1)));

    expect(getDashboardData).toHaveBeenCalledTimes(2);
    // Silent: the ready dashboard stayed on screen, no loading state.
    expect(
      renderer.root.findAll(n => n.props.testID === 'dashboard-loading'),
    ).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('links "See all" to the transactions screen', async () => {
    const { renderer, onSeeAll } = await renderDashboard(resolved);
    await ReactTestRenderer.act(async () => {
      renderer.root
        .findAll(
          node =>
            node.props.accessibilityRole === 'button' &&
            typeof node.props.onPress === 'function',
        )
        .find(node => allTextOf(node).includes('See all'))
        ?.props.onPress();
    });
    expect(onSeeAll).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('"Pay card bill" from the card-due figure', async () => {
    const onPayCardBill = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <DashboardView
            repository={resolved}
            getNow={getNow}
            onSeeAllTransactions={jest.fn()}
            onPayCardBill={onPayCardBill}
          />
        </ThemeProvider>,
      );
    });
    const pay = byTestId(renderer, 'pay-card-bill');
    expect(pay.props.accessibilityLabel).toMatch(
      /^Card due ₹.+\. Pay card bill$/,
    );
    expect(allText(renderer)).toContain('Pay ›');
    await ReactTestRenderer.act(async () => pay.props.onPress());
    expect(onPayCardBill).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('opens the monthly summary (analytics) from the insights link', async () => {
    const onOpenSummary = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <DashboardView
            repository={resolved}
            getNow={getNow}
            onSeeAllTransactions={jest.fn()}
            onOpenSummary={onOpenSummary}
          />
        </ThemeProvider>,
      );
    });
    await ReactTestRenderer.act(async () =>
      byTestId(renderer, 'open-summary').props.onPress(),
    );
    expect(onOpenSummary).toHaveBeenCalledTimes(1);
    expect(onOpenSummary).toHaveBeenCalledWith(false);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

/** The style a Pressable actually renders with (its own `style` may be a function). */
function hostStyle(renderer: ReactTestRenderer.ReactTestRenderer, id: string) {
  const host = renderer.root.find(
    n =>
      n.props.testID === id &&
      typeof n.type === 'string' &&
      typeof n.props.style !== 'function',
  );
  return StyleSheet.flatten(host.props.style);
}

function allTextOf(node: ReactTestRenderer.ReactTestInstance): string {
  return node
    .findAllByType(Text)
    .map(t => [t.props.children].flat().join(''))
    .join(' ');
}

describe('DashboardView — no monthly budget yet', () => {
  it('prompts to set a budget instead of claiming it is used up', async () => {
    const noBudget: DashboardRepository = {
      getDashboardData: () =>
        Promise.resolve({ ...buildMockDashboardData(NOW), monthlyBudget: 0 }),
    };
    const { renderer } = await renderDashboard(noBudget);
    const text = allText(renderer);
    expect(text).toContain(
      "Set a monthly budget to see what's safe to spend today",
    );
    expect(text).not.toContain('Monthly budget used up');
    expect(text).not.toContain('Over by');
    expect(
      renderer.root.findAll(n => n.props.testID === 'pocket-arc'),
    ).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('DashboardView — "Hide amounts on Home" preference', () => {
  it('starts masked when the preference is on, and follows changes to it', async () => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    const view = (hideAmountsByDefault: boolean) => (
      <ThemeProvider scheme="light">
        <DashboardView
          repository={resolved}
          getNow={getNow}
          onSeeAllTransactions={jest.fn()}
          hideAmountsByDefault={hideAmountsByDefault}
        />
      </ThemeProvider>
    );
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(view(true));
    });
    expect(allText(renderer)).toContain('Show amounts');
    expect(allText(renderer)).not.toMatch(/₹\d/);

    await ReactTestRenderer.act(async () => renderer.update(view(false)));
    expect(allText(renderer)).toMatch(/₹\d/);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('DashboardView — re-masking when the app goes to the background', () => {
  type Listener = (state: string) => void;
  let listeners: Listener[] = [];
  beforeEach(() => {
    listeners = [];
    jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      fn: Listener,
    ) => {
      listeners.push(fn);
      return {
        remove: () => {
          listeners = listeners.filter(l => l !== fn);
        },
      };
    }) as never);
  });
  afterEach(() => jest.restoreAllMocks());

  async function showThenBackground(hideAmountsByDefault: boolean) {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <DashboardView
            repository={resolved}
            getNow={getNow}
            onSeeAllTransactions={jest.fn()}
            hideAmountsByDefault={hideAmountsByDefault}
          />
        </ThemeProvider>,
      );
    });
    if (hideAmountsByDefault) {
      // The user reveals amounts for now.
      await ReactTestRenderer.act(async () => {
        byTestId(renderer, 'toggle-amounts').props.onPress();
      });
    }
    expect(allText(renderer)).toMatch(/₹\d/);
    await ReactTestRenderer.act(async () => {
      listeners.forEach(fn => fn('background'));
    });
    return renderer;
  }

  it('hides amounts again when the preference is on', async () => {
    const renderer = await showThenBackground(true);
    expect(allText(renderer)).not.toMatch(/₹\d/);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('leaves Home alone when the preference is off', async () => {
    const renderer = await showThenBackground(false);
    expect(allText(renderer)).toMatch(/₹\d/);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('DashboardView — layout and wording', () => {
  it('lets the date fill the header and the amounts pill shrink, at ≥ 44pt', async () => {
    const { renderer } = await renderDashboard(resolved);
    const title = renderer.root.find(
      n => n.type === Text && n.props.testID === 'home-date',
    );
    expect(StyleSheet.flatten(title.props.style).flex).toBe(1);
    const toggle = hostStyle(renderer, 'toggle-amounts');
    expect(toggle.flexShrink).toBe(1);
    expect(toggle.minHeight).toBeGreaterThanOrEqual(44);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('says the balance is an estimate from what was logged (F4)', async () => {
    const { renderer } = await renderDashboard(resolved);
    const basis = renderer.root.find(
      n => n.type === Text && n.props.testID === 'balance-basis',
    );
    expect(allTextOf(basis)).toBe("Estimated from what you've logged");
    const tile = renderer.root.find(
      n =>
        n.props.testID === 'open-accounts' &&
        typeof n.props.accessibilityLabel === 'string',
    );
    // Screen readers hear "estimated" too.
    expect(tile.props.accessibilityLabel).toBe(
      'Balance, estimated, ₹1,17,530 across 4 accounts',
    );
    // The number itself is unchanged.
    expect(allText(renderer)).toContain('₹1,17,530');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('keeps headline amounts on one line, shrinking at large font sizes', async () => {
    const { renderer } = await renderDashboard(resolved);
    for (const id of ['balance-amount', 'allowance-amount', 'spent-amount']) {
      const amount = renderer.root.find(
        n => n.type === Text && n.props.testID === id,
      );
      expect(amount.props.numberOfLines).toBe(1);
      expect(amount.props.adjustsFontSizeToFit).toBe(true);
      // Screen readers still get the full amount.
      expect(amount.props.accessibilityLabel).toMatch(/rupees$/);
    }
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

describe('RecentTransactionsCard — opening the editor', () => {
  const base = {
    accountId: 'acc-test',
    currency: 'INR',
    occurredAt: '2026-12-10T06:30:00Z',
  } as const;
  const transactions: Transaction[] = [
    {
      ...base,
      id: 'tx-income',
      kind: 'income',
      amount: 500_00,
      source: 'Test Employer',
    },
    {
      ...base,
      id: 'tx-spend',
      kind: 'expense',
      amount: 120_00,
      categoryId: 'food',
      merchant: 'Test Merchant',
    },
    {
      ...base,
      id: 'tx-refund',
      kind: 'refund',
      amount: 80_00,
      categoryId: 'shopping',
      merchant: 'Test Online Store',
    },
  ];

  async function renderCard(onEditTransaction?: (id: string) => void) {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        <ThemeProvider scheme="light">
          <RecentTransactionsCard
            transactions={transactions}
            hidden={false}
            onSeeAll={jest.fn()}
            onEditTransaction={onEditTransaction}
            now="2026-12-12T08:30:00Z"
          />
        </ThemeProvider>,
      );
    });
    return renderer;
  }

  const rowButton = (
    renderer: ReactTestRenderer.ReactTestRenderer,
    name: string,
  ) =>
    renderer.root.findAll(
      n =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function' &&
        typeof n.props.accessibilityLabel === 'string' &&
        n.props.accessibilityLabel.startsWith(name),
    );

  it('opens income and spends in the editor, like the Transactions list', async () => {
    const onEdit = jest.fn();
    const renderer = await renderCard(onEdit);
    await ReactTestRenderer.act(async () =>
      rowButton(renderer, 'Test Employer')[0].props.onPress(),
    );
    expect(onEdit).toHaveBeenLastCalledWith('tx-income');
    await ReactTestRenderer.act(async () =>
      rowButton(renderer, 'Test Merchant')[0].props.onPress(),
    );
    expect(onEdit).toHaveBeenLastCalledWith('tx-spend');
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('leaves refunds as plain rows (no editor yet, F5)', async () => {
    const renderer = await renderCard(jest.fn());
    expect(rowButton(renderer, 'Test Online Store')).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('keeps every row plain when no editor is wired up', async () => {
    const renderer = await renderCard(undefined);
    expect(rowButton(renderer, 'Test Employer')).toHaveLength(0);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
