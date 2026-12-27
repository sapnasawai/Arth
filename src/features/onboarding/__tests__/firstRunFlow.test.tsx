/**
 * @format
 */

import ReactTestRenderer from 'react-test-renderer';
import { Alert, type AlertButton } from 'react-native';
import App from '../../../../App';

// End to end through the real app and the (Node SQLite) database: the dev
// seed gives an account, so the app opens on Home; "Delete all data" must
// bring onboarding back, and finishing it must land on Home again.

let renderer: ReactTestRenderer.ReactTestRenderer | undefined;

afterEach(async () => {
  await ReactTestRenderer.act(async () => renderer?.unmount());
  renderer = undefined;
  jest.restoreAllMocks();
});

async function waitFor(id: string) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (renderer!.root.findAll(n => n.props.testID === id).length > 0) {
      return;
    }
    await ReactTestRenderer.act(
      () => new Promise<void>(resolve => setTimeout(resolve, 10)),
    );
  }
  throw new Error(`Timed out waiting for ${id}`);
}

function interactive(id: string) {
  return renderer!.root.find(
    n =>
      n.props.testID === id &&
      (typeof n.props.onPress === 'function' ||
        typeof n.props.onChangeText === 'function'),
  );
}

const press = (id: string) =>
  ReactTestRenderer.act(async () => interactive(id).props.onPress());
const type = (id: string, value: string) =>
  ReactTestRenderer.act(async () => interactive(id).props.onChangeText(value));

test('"Delete all data" brings back onboarding, which ends on Home', async () => {
  // Confirm every alert by pressing its destructive button.
  jest
    .spyOn(Alert, 'alert')
    .mockImplementation((_title, _message, buttons?: AlertButton[]) => {
      buttons?.find(b => b.style === 'destructive')?.onPress?.();
    });

  await ReactTestRenderer.act(async () => {
    renderer = ReactTestRenderer.create(<App />);
  });
  await waitFor('dashboard-ready');

  await press('tab-Settings');
  await waitFor('delete-all-data');
  await press('delete-all-data');

  await waitFor('onboarding-welcome');
  expect(
    renderer!.root.findAll(n => n.props.testID === 'tab-Home'),
  ).toHaveLength(0);

  await press('onboarding-start');
  await waitFor('account-name');
  await type('account-name', 'Test Cash');
  await type('account-balance', '500');
  await press('save-account');

  await waitFor('onboarding-budget-skip');
  // Capture isn't supported in Jest (no Android native module), so skipping
  // the budget finishes onboarding.
  await press('onboarding-budget-skip');

  await waitFor('dashboard-ready');
  await waitFor('allowance-set-budget');
});
