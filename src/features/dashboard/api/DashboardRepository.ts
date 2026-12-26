import type {
  Account,
  BillPayment,
  Paise,
  RecurringBill,
  Transaction,
} from '../../../core/types';

// Defined in core so domain logic doesn't depend on a feature.
export type { BillPayment, RecurringBill };

/** Raw data the dashboard needs. Derived numbers are computed in `buildDashboardModel`. */
export interface DashboardData {
  accounts: Account[];
  transactions: Transaction[];
  monthlyBudget: Paise;
  recurringBills: RecurringBill[];
  billPayments: BillPayment[];
}

/**
 * Where dashboard data comes from. Screens depend on this interface, not on a
 * source: today a mock, later on-device storage or the API, with no UI changes.
 */
export interface DashboardRepository {
  getDashboardData(): Promise<DashboardData>;
}
