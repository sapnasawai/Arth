import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_PREFERENCES,
  type Preferences,
  type PreferencesRepository,
  type ThemePreference,
} from '../../../data/repositories/preferencesRepository';

export interface PreferencesContextValue {
  preferences: Preferences;
  /** False until the stored preferences have been read (or failed to). */
  loaded: boolean;
  /** Applies at once; persists in the background and reverts if that fails. */
  setTheme(theme: ThemePreference): Promise<void>;
  setHideAmounts(hide: boolean): Promise<void>;
  /** Re-reads storage, e.g. after "Delete all data" reset everything. */
  reload(): Promise<void>;
}

/**
 * Used until storage has been read, and if it can't be: amounts stay hidden
 * (fail closed), because the user may have asked for that. The theme is
 * cosmetic, so it just follows the phone.
 */
export const UNREAD_PREFERENCES: Preferences = {
  ...DEFAULT_PREFERENCES,
  hideAmounts: true,
};

// Without a provider (screen tests, previews) everything is the default and
// changes aren't stored.
const PreferencesContext = createContext<PreferencesContextValue>({
  preferences: DEFAULT_PREFERENCES,
  loaded: true,
  setTheme: async () => {},
  setHideAmounts: async () => {},
  reload: async () => {},
});

interface PreferencesProviderProps {
  repository: PreferencesRepository;
  children: ReactNode;
}

export function PreferencesProvider({
  repository,
  children,
}: PreferencesProviderProps) {
  const [preferences, setPreferences] =
    useState<Preferences>(UNREAD_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  // The latest value, updated synchronously with every change (state only
  // updates on the next render), so the setters never read a stale value.
  const latest = useRef(preferences);
  const commit = useCallback((next: Preferences) => {
    latest.current = next;
    setPreferences(next);
  }, []);
  // Bumped by every change to a key. A failed save reverts only if no newer
  // change to that key has happened since, so it can't undo a later choice.
  const changeCount = useRef<Record<keyof Preferences, number>>({
    theme: 0,
    hideAmounts: 0,
  });

  const reload = useCallback(async () => {
    try {
      commit(await repository.getPreferences());
    } catch {
      // Unreadable storage must not keep the app from starting. Not logged
      // (project rule: no storage errors in logs).
      commit(UNREAD_PREFERENCES);
    } finally {
      setLoaded(true);
    }
  }, [repository, commit]);

  useEffect(() => {
    reload();
  }, [reload]);

  const update = useCallback(
    async <K extends keyof Preferences>(
      key: K,
      value: Preferences[K],
      save: () => Promise<void>,
    ) => {
      const change = ++changeCount.current[key];
      const previous = latest.current[key];
      commit({ ...latest.current, [key]: value });
      try {
        await save();
      } catch (error) {
        if (changeCount.current[key] === change) {
          commit({ ...latest.current, [key]: previous });
        }
        throw error;
      }
    },
    [commit],
  );

  const value = useMemo<PreferencesContextValue>(
    () => ({
      preferences,
      loaded,
      reload,
      setTheme: theme =>
        update('theme', theme, () => repository.setTheme(theme)),
      setHideAmounts: hide =>
        update('hideAmounts', hide, () => repository.setHideAmounts(hide)),
    }),
    [preferences, loaded, reload, update, repository],
  );

  return (
    <PreferencesContext.Provider value={value}>
      {children}
    </PreferencesContext.Provider>
  );
}

export function usePreferences(): PreferencesContextValue {
  return useContext(PreferencesContext);
}
