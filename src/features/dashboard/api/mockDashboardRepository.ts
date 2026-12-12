import { buildMockDashboardData } from '../mocks/mockDashboardData';
import type { DashboardRepository } from './DashboardRepository';

/**
 * Serves synthetic data asynchronously, like a real source would, so loading
 * and error states are exercised now rather than bolted on later.
 */
export function createMockDashboardRepository(
  getNow: () => string = () => new Date().toISOString(),
  delayMs = 300,
): DashboardRepository {
  return {
    getDashboardData: () =>
      new Promise(resolve =>
        setTimeout(() => resolve(buildMockDashboardData(getNow())), delayMs),
      ),
  };
}
