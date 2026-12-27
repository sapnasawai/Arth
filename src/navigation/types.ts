import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import type {
  CompositeScreenProps,
  NavigatorScreenParams,
} from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { CategoryId } from '../core/types';

// `undefined` means the route takes no params. Adding a param here makes
// TypeScript require it at every navigate() call site.
export type MainTabParamList = {
  Home: undefined;
  Transactions: undefined;
  Budgets: undefined;
  Settings: undefined;
};

// Full-screen flows (e.g. add transaction, import) will be added here so they
// open above the tab bar.
export type RootStackParamList = {
  MainTabs: NavigatorScreenParams<MainTabParamList>;
  AddExpense: undefined;
  EditExpense: { transactionId: string };
  CaptureSetup: undefined;
  ReviewCaptures: undefined;
  /** No category: the overall monthly budget. */
  EditBudget: { categoryId?: CategoryId };
  Bills: undefined;
  /** No billId: a new bill. */
  EditBill: { billId?: string };
  MarkBillPaid: { billId: string };
  Accounts: undefined;
  /** No accountId: a new account. */
  EditAccount: { accountId?: string };
  /** `hidden` carries Home's "Hide amounts" choice. */
  MonthlySummary: { hidden?: boolean } | undefined;
  CategoryRules: undefined;
  /**
   * Move money between own accounts. `transferId`: edit that transfer.
   * `payCard`: "Pay card bill", preselecting the card that owes the most.
   */
  Transfer: { transferId?: string; payCard?: boolean } | undefined;
  // First-run onboarding (shown instead of MainTabs; see features/onboarding).
  OnboardingWelcome: undefined;
  OnboardingAccount: undefined;
  OnboardingBudget: undefined;
  /** Android only: introduces automatic capture. */
  OnboardingCapture: undefined;
};

export type RootStackScreenProps<T extends keyof RootStackParamList> =
  NativeStackScreenProps<RootStackParamList, T>;

export type MainTabScreenProps<T extends keyof MainTabParamList> =
  CompositeScreenProps<
    BottomTabScreenProps<MainTabParamList, T>,
    RootStackScreenProps<keyof RootStackParamList>
  >;

// Types the global useNavigation() hook so it knows every route in the app.
declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
