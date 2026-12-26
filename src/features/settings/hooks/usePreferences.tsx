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
    useState<Preferences>(DEFAULT_PREFERENCES);
  const [loaded, setLoaded] = useState(false);
  // Read by the setters so a failed save reverts to the latest value.
  const current = useRef(preferences);
  useEffect(() => {
    current.current = preferences;
  }, [preferences]);

  const reload = useCallback(async () => {
    try {
      setPreferences(await repository.getPreferences());
    } catch {
      // Unreadable storage must not keep the app from starting: use defaults.
      // Not logged (project rule: no storage errors in logs).
      setPreferences(DEFAULT_PREFERENCES);
    } finally {
      setLoaded(true);
    }
  }, [repository]);

  useEffect(() => {
    reload();
  }, [reload]);

  const update = useCallback(
    async <K extends keyof Preferences>(
      key: K,
      value: Preferences[K],
      save: () => Promise<void>,
    ) => {
      const previous = current.current[key];
      setPreferences(p => ({ ...p, [key]: value }));
      try {
        await save();
      } catch (error) {
        setPreferences(p => ({ ...p, [key]: previous }));
        throw error;
      }
    },
    [],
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
