export type Locale = 'vi' | 'en';
export type Theme = 'light' | 'dark';
export interface Preferences { locale: Locale; theme: Theme }
export const PREFERENCES_KEY = 'hcmut-planner:preferences:v1';
export const DEFAULT_PREFERENCES: Preferences = { locale: 'vi', theme: 'light' };
export function parsePreferences(raw: string | null): Preferences {
  try {
    const value: unknown = JSON.parse(raw || 'null');
    if (!value || typeof value !== 'object') return { ...DEFAULT_PREFERENCES };
    return { locale: 'locale' in value && value.locale === 'en' ? 'en' : 'vi', theme: 'theme' in value && value.theme === 'dark' ? 'dark' : 'light' };
  } catch { return { ...DEFAULT_PREFERENCES }; }
}
