import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { DEFAULT_PREFERENCES, PREFERENCES_KEY, parsePreferences, type Locale, type Preferences, type Theme } from './preferences.js';
import { translate } from './i18n.js';

interface PreferenceContext extends Preferences {
  setLocale: (locale: Locale) => void;
  setTheme: (theme: Theme) => void;
  t: (source: string, values?: readonly unknown[]) => string;
}
const Context = createContext<PreferenceContext | null>(null);
function readPreferences() {
  try { return parsePreferences(localStorage.getItem(PREFERENCES_KEY)); }
  catch { return { ...DEFAULT_PREFERENCES }; }
}
export function PreferencesProvider({ children }: { children: ReactNode }) {
  const [preferences, setPreferences] = useState(readPreferences);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', preferences.theme === 'dark');
    document.documentElement.lang = preferences.locale;
    document.documentElement.style.colorScheme = preferences.theme;
    const guide = window.location.pathname.startsWith('/huong-dan');
    document.title = preferences.locale === 'en' ? `${guide ? 'User guide' : 'Compact schedules'} · HCMUT Planner` : guide ? 'Hướng dẫn sử dụng · HCMUT Planner' : 'HCMUT Planner · Lịch học gọn, mọi học kỳ';
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); } catch { /* In-memory preferences still work when storage is unavailable. */ }
  }, [preferences]);
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === PREFERENCES_KEY || event.key === null) setPreferences(readPreferences()); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const value = useMemo<PreferenceContext>(() => ({
    ...preferences,
    setLocale: locale => setPreferences(current => ({ ...current, locale })),
    setTheme: theme => setPreferences(current => ({ ...current, theme })),
    t: (source, values) => translate(preferences.locale, source, values),
  }), [preferences]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function usePreferences() {
  const value = useContext(Context);
  if (!value) throw new Error('PreferencesProvider is required.');
  return value;
}
