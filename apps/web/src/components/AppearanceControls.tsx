import { Moon, Sun } from 'lucide-react';
import { usePreferences } from '../lib/PreferencesProvider.js';

export default function AppearanceControls() {
  const { theme, locale, setTheme, setLocale, t } = usePreferences();
  const themeLabel = t(theme === 'light' ? 'Chuyển sang giao diện tối' : 'Chuyển sang giao diện sáng');
  return <div className="appearance-controls flex shrink-0 items-center gap-1.5" role="group" aria-label={t('Giao diện và ngôn ngữ')}>
    <button type="button" className="icon-button border border-slate-200 bg-surface" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} aria-label={themeLabel} title={themeLabel}>
      {theme === 'light' ? <Moon size={17} aria-hidden="true" /> : <Sun size={17} aria-hidden="true" />}
    </button>
    <select className="min-h-10 rounded-lg border border-slate-200 bg-surface px-2 text-xs font-semibold text-ink" aria-label={t('Ngôn ngữ giao diện')} value={locale} onChange={event => setLocale(event.target.value === 'en' ? 'en' : 'vi')}>
      <option value="vi">🇻🇳 VI</option><option value="en">🇺🇸 EN</option>
    </select>
  </div>;
}
