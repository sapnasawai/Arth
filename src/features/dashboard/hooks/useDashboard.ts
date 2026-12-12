import { useCallback, useEffect, useRef, useState } from 'react';
import type { DashboardRepository } from '../api/DashboardRepository';
import {
  buildDashboardModel,
  type DashboardModel,
} from '../model/buildDashboardModel';

export type DashboardState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; model: DashboardModel; now: string };

// Module-level so its identity is stable: a new function each render would
// re-trigger the load effect forever.
const systemNow = () => new Date().toISOString();

/**
 * Loads dashboard data and derives the view model. The screen switches on
 * `state.status`, so every state must be handled. `repository` must be stable
 * across renders (create it once, outside the component).
 */
export function useDashboard(
  repository: DashboardRepository,
  getNow: () => string = systemNow,
) {
  const [state, setState] = useState<DashboardState>({ status: 'loading' });
  // Ignore results from an older request if a newer reload has started.
  // (setState after unmount is a no-op in React 18+, so no cleanup is needed.)
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setState({ status: 'loading' });
    try {
      const data = await repository.getDashboardData();
      const now = getNow();
      if (id === requestId.current) {
        setState({
          status: 'ready',
          model: buildDashboardModel(data, now),
          now,
        });
      }
    } catch {
      // Deliberately not logging the error: it could contain financial data.
      if (id === requestId.current) {
        setState({ status: 'error' });
      }
    }
  }, [repository, getNow]);

  useEffect(() => {
    load();
  }, [load]);

  return { state, reload: load };
}
