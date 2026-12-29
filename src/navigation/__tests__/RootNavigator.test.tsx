/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import App from '../../../App';

let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

async function renderApp() {
  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  return renderer!;
}

// Unmount so navigation work doesn't keep running after the test ends.
afterEach(async () => {
  await ReactTestRenderer.act(async () => renderer?.unmount());
  renderer = undefined;
});

// Host components only, so composite wrappers passing the same prop don't
// produce duplicate matches.
function findByTestId(root: ReactTestRenderer.ReactTestInstance, id: string) {
  return root.find(
    node => node.props.testID === id && typeof node.type === 'string',
  );
}

// The tab button's press handler lives on the Pressable, not its host View.
function findPressable(root: ReactTestRenderer.ReactTestInstance, id: string) {
  return root.find(
    node =>
      node.props.testID === id && typeof node.props.onPress === 'function',
  );
}

test('shows the four main tabs and starts on the Home dashboard', async () => {
  const { root } = await renderApp();

  for (const tab of ['Home', 'Transactions', 'Budgets', 'Settings']) {
    expect(findByTestId(root, `tab-${tab}`)).toBeTruthy();
  }
  // End to end through the storage layer: key → encrypted DB (Node SQLite in
  // tests) → migrations → dev seed → repository → rendered dashboard.
  await waitForTestId(root, 'dashboard-ready');
  expect(root.findAll(n => n.props.testID === 'dashboard-error')).toHaveLength(
    0,
  );
});

test('the raised Add button in the tab bar opens the Add spend screen', async () => {
  const { root } = await renderApp();
  await waitForTestId(root, 'dashboard-ready');

  await ReactTestRenderer.act(async () => {
    findPressable(root, 'add-spend').props.onPress();
  });
  await waitForTestId(root, 'amount-input');
});

test('an iOS modal has a Cancel button in its header that closes it', async () => {
  // Jest runs the react-native preset as iOS.
  const { root } = await renderApp();
  await waitForTestId(root, 'dashboard-ready');

  await ReactTestRenderer.act(async () => {
    findPressable(root, 'add-spend').props.onPress();
  });
  await waitForTestId(root, 'amount-input');

  const cancel = findPressable(root, 'header-cancel');
  expect(cancel.props.accessibilityRole).toBe('button');
  expect(cancel.props.accessibilityLabel).toBe('Cancel');
  await ReactTestRenderer.act(async () => {
    cancel.props.onPress();
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    if (root.findAll(n => n.props.testID === 'amount-input').length === 0) {
      break;
    }
    await ReactTestRenderer.act(
      () => new Promise<void>(resolve => setTimeout(resolve, 10)),
    );
  }
  expect(root.findAll(n => n.props.testID === 'amount-input')).toHaveLength(0);
});

async function waitForTestId(
  root: ReactTestRenderer.ReactTestInstance,
  id: string,
) {
  for (let attempt = 0; attempt < 50; attempt++) {
    if (root.findAll(n => n.props.testID === id).length > 0) {
      return;
    }
    await ReactTestRenderer.act(
      () => new Promise<void>(resolve => setTimeout(resolve, 10)),
    );
  }
  throw new Error(`Timed out waiting for ${id}`);
}

test('pressing a tab shows that tab', async () => {
  const { root } = await renderApp();

  await ReactTestRenderer.act(async () => {
    findPressable(root, 'tab-Transactions').props.onPress();
  });

  // The real Transactions screen, loaded from the (test) database.
  await waitForTestId(root, 'transactions-ready');
});

test('the tab bar exposes tabs, their selected state and the Add button to screen readers', async () => {
  const { root } = await renderApp();

  const home = findPressable(root, 'tab-Home');
  expect(home.props.accessibilityRole).toBe('tab');
  // The title only: the tab role and the tablist give the position, so the
  // label mustn't repeat it ("Home, tab, 1 of 4" was read twice).
  expect(home.props.accessibilityLabel).toBe('Home');
  expect(
    root.findAll(
      n =>
        n.props.accessibilityRole === 'tablist' && typeof n.type === 'string',
    ),
  ).toHaveLength(1);
  expect(home.props.accessibilityState).toEqual({ selected: true });
  expect(findPressable(root, 'tab-Settings').props.accessibilityState).toEqual({
    selected: false,
  });

  const add = findPressable(root, 'add-spend');
  expect(add.props.accessibilityRole).toBe('button');
  expect(add.props.accessibilityLabel).toBe('Add spend or income');

  await ReactTestRenderer.act(async () => {
    findPressable(root, 'tab-Settings').props.onPress();
  });
  expect(findPressable(root, 'tab-Settings').props.accessibilityState).toEqual({
    selected: true,
  });
});
