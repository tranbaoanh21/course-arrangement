import { useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { errorMessage } from '@planner/shared/types';
import { completeAuthCallback } from '../lib/authCallback.js';
import { getSupabase } from '../lib/supabase.js';
import { usePreferences } from '../lib/PreferencesProvider.js';
import Brand from '../components/Brand.js';
import AppearanceControls from '../components/AppearanceControls.js';

export default function AuthCallback() {
  const { t } = usePreferences();
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    // Capture the callback before scrubbing credentials from history/referrers.
    const pending = completeAuthCallback(window.location.href, () => getSupabase().auth);
    window.history.replaceState(null, '', '/auth/callback');
    pending.then(() => {
      if (!cancelled) window.location.replace('/');
    }).catch((reason: unknown) => {
      if (!cancelled) setError(errorMessage(reason));
    });
    return () => { cancelled = true; };
  }, []);
  return (
    <main className="min-h-screen bg-paper p-4 sm:p-8">
      <div className="mx-auto flex max-w-6xl justify-end"><AppearanceControls /></div>
      <section className="mx-auto mt-16 max-w-md rounded-xl border border-slate-200 bg-surface p-8 text-center">
        <Brand className="mx-auto h-auto w-64 max-w-full" />
        <h1 className="mt-8 text-xl font-semibold text-ink">{error ? t('Chưa thể đăng nhập') : t('Đang hoàn tất đăng nhập')}</h1>
        {error ? <>
          <p role="alert" className="mt-4 text-sm leading-6 text-slate-600">{t(error)}</p>
          <a className="primary-button mt-6 w-full" href="/">{t('Quay lại đăng nhập')}</a>
        </> : <p role="status" className="mt-4 flex items-center justify-center gap-2 text-sm text-slate-600">
          <LoaderCircle size={18} className="animate-spin" aria-hidden="true" />{t('Vui lòng chờ trong giây lát…')}
        </p>}
      </section>
    </main>
  );
}
