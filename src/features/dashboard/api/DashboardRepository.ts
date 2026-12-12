import type {
  Account,
  CategoryId,
  Paise,
  Transaction,
} from '../../../core/types';

export interface RecurringBill {
  id: string;
  name: string;
  amount: Paise;
  /** Day of the month (1–31, IST) the bill is due. */
  dueDay: number;
  categoryId: CategoryId;
}

/** Raw data the dashboard needs. Derived numbers are computed in `buildDashboardModel`. */
export interface DashboardData {
  accounts: Account[];
  transactions: Transaction[];
  monthlyBudget: Paise;
  recurringBills: RecurringBill[];
}

/**
 * Where dashboard data comes from. Screens depend on this interface, not on a
 * source: today a mock, later on-device storage or the API, with no UI changes.
 */
export interface DashboardRepository {
  getDashboardData(): Promise<DashboardData>;
}
