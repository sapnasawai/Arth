/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { AppState, Text } from 'react-native';
import { ThemeProvider } from '../../../ui';
import type {
  DashboardData,
  DashboardRepository,
} from '../api/DashboardRepository';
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
      'Good afternoon',
      'Total available balance',
      'Safe to spend today',
      'Income this month',
      'Spending by category',
      'Monthly spending',
      'Recent transactions',
    ]) {
      expect(text).toContain(heading);
    }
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
    expect(allText(renderer)).toContain('Safe to spend today');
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
    expect(allText(renderer)).toContain(' · Pay ›');
    await ReactTestRenderer.act(async () => pay.props.onPress());
    expect(onPayCardBill).toHaveBeenCalledTimes(1);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });

  it('opens analytics from the category and monthly cards', async () => {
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
    for (const label of [
      'Open spending by category details',
      'Open monthly spending details',
    ]) {
      await ReactTestRenderer.act(async () =>
        renderer.root
          .find(
            n =>
              n.props.accessibilityLabel === label &&
              typeof n.props.onPress === 'function',
          )
          .props.onPress(),
      );
    }
    expect(onOpenSummary).toHaveBeenCalledTimes(2);
    expect(onOpenSummary).toHaveBeenCalledWith(false);
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});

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
    expect(text).toContain('Set a monthly budget');
    expect(text).not.toContain('Monthly budget used up');
    expect(text).not.toContain('Over by');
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
