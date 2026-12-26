/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, Text } from 'react-native';
import type { CategoryRule } from '../../../core/categoryRules';
import { ThemeProvider } from '../../../ui';
import { CategoryRulesView } from '../screens/CategoryRulesScreen';

// Synthetic merchants only.
const RULES: CategoryRule[] = [
  { merchantKey: 'test cafe', merchantName: 'Test Cafe', categoryId: 'food' },
  {
    merchantKey: 'test mart',
    merchantName: 'Test Mart',
    categoryId: 'groceries',
  },
];

function fakeRepo(initial: CategoryRule[]) {
  let rules = [...initial];
  return {
    listRules: jest.fn(async () => rules),
    deleteRule: jest.fn(async (key: string) => {
      rules = rules.filter(r => r.merchantKey !== key);
    }),
  };
}

async function mount(repo: ReturnType<typeof fakeRepo>) {
  let r!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {
    r = ReactTestRenderer.create(
      <ThemeProvider scheme="light">
        <CategoryRulesView repository={repo} />
      </ThemeProvider>,
    );
  });
  const text = () =>
    r.root
      .findAllByType(Text)
      .map(t => [t.props.children].flat().join(''))
      .join('\n');
  const deleteButton = (key: string) =>
    r.root.find(
      n =>
        n.props.testID === `delete-rule-${key}` &&
        typeof n.props.onPress === 'function',
    );
  return { r, text, deleteButton };
}

describe('CategoryRulesView', () => {
  afterEach(() => jest.restoreAllMocks());

  it('lists each rule as merchant → category', async () => {
    const { text, deleteButton } = await mount(fakeRepo(RULES));
    expect(text()).toContain('Test Cafe');
    expect(text()).toContain('Food & dining');
    expect(text()).toContain('Test Mart');
    expect(text()).toContain('Groceries');
    expect(text()).toContain("Rules never change spends you've already saved");
    expect(deleteButton('test cafe').props.accessibilityLabel).toBe(
      'Delete rule for Test Cafe',
    );
  });

  it('shows an empty state', async () => {
    const { text } = await mount(fakeRepo([]));
    expect(text()).toContain('No rules yet');
  });

  it('asks before deleting, and deletes only on confirm', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const repo = fakeRepo(RULES);
    const { text, deleteButton } = await mount(repo);

    await ReactTestRenderer.act(async () =>
      deleteButton('test cafe').props.onPress(),
    );
    expect(alert.mock.calls[0][0]).toBe('Delete this rule?');
    expect(alert.mock.calls[0][1]).toContain(
      'Spends already saved keep their category',
    );
    expect(repo.deleteRule).not.toHaveBeenCalled();

    const buttons = alert.mock.calls[0][2]!;
    await ReactTestRenderer.act(async () => {
      await buttons.find(b => b.style === 'destructive')!.onPress!();
    });
    expect(repo.deleteRule).toHaveBeenCalledWith('test cafe');
    expect(text()).not.toContain('Test Cafe');
    expect(text()).toContain('Test Mart');
  });

  it('says so when deleting fails, keeping the rule', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const repo = fakeRepo(RULES);
    repo.deleteRule.mockRejectedValueOnce(new Error('db'));
    const { text, deleteButton } = await mount(repo);
    await ReactTestRenderer.act(async () =>
      deleteButton('test cafe').props.onPress(),
    );
    await ReactTestRenderer.act(async () => {
      await alert.mock.calls[0][2]!.find(b => b.style === 'destructive')!
        .onPress!();
    });
    expect(text()).toContain("Couldn't delete");
    expect(text()).toContain('Test Cafe');
  });

  it('says so when rules can’t be loaded', async () => {
    const repo = fakeRepo(RULES);
    repo.listRules.mockRejectedValueOnce(new Error('db'));
    const { text } = await mount(repo);
    expect(text()).toContain("Couldn't load your rules");
  });
});
