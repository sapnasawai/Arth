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
  // The dashboard is still loading its (mock) data at this point.
  expect(findByTestId(root, 'dashboard-loading')).toBeTruthy();
});

test('pressing a tab shows that tab', async () => {
  const { root } = await renderApp();

  await ReactTestRenderer.act(async () => {
    findPressable(root, 'tab-Transactions').props.onPress();
  });

  expect(findByTestId(root, 'placeholder-Transactions')).toBeTruthy();
});
