import { usePreferences } from '../lib/PreferencesProvider.js';
import { useState, type FormEvent } from 'react';
import type { SignupInput } from '@planner/shared/validation';
import { errorMessage } from '@planner/shared/types';
import { ArrowUpRight, BookOpen, Check, LoaderCircle } from 'lucide-react';
import Brand from './Brand.js';
import AppearanceControls from './AppearanceControls.js';
import ScheduleSketch from './ScheduleSketch.js';

export default function AuthScreen({ onAuthenticate, preview = false, onGoogleAuthenticate }: { onAuthenticate: (mode: string, form: SignupInput) => Promise<string | undefined>; preview?: boolean; onGoogleAuthenticate?: () => Promise<void> }) {
  const { t } = usePreferences();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const guideHref = preview ? '/huong-dan?demo=1' : '/huong-dan';

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSubmitting('email');
    try {
      setMessage(await onAuthenticate(mode, form) || '');
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSubmitting(null);
    }
  }

  async function handleGoogle() {
    setError('');
    setSubmitting('google');
    try {
      await onGoogleAuthenticate?.();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSubmitting(null);
    }
  }

  return (
    <>
    <main className="min-h-screen bg-paper p-4 sm:p-8">
      <div className="mx-auto mb-3 flex max-w-6xl justify-end"><AppearanceControls /></div>
      <div className="mx-auto grid min-h-[calc(100vh-7.5rem)] max-w-6xl overflow-hidden rounded-xl border border-slate-200 bg-surface shadow-[0_2px_12px_rgb(0_0_0/0.03)] lg:grid-cols-[1.1fr_0.9fr]">
        <section className="hidden flex-col items-center justify-center border-r border-slate-200 bg-slate-50 px-10 py-12 text-center lg:flex">
          <Brand variant="full" className="h-auto w-full max-w-[300px] object-contain" />
          <p className="mt-7 max-w-md text-lg font-medium leading-7 tracking-tight text-ink">{t("Hỗ trợ xếp lịch học gọn hơn, giúp bạn tiết kiệm thời gian sắp xếp và di chuyển đến trường.")}</p>
          <ScheduleSketch className="mt-7" />
          <a href={guideHref} className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg text-sm font-semibold text-brand-fg underline decoration-blue-200 underline-offset-4 hover:text-brand-strong hover:decoration-brand">
            <BookOpen size={17} aria-hidden="true" />{" "}{t("Hướng dẫn sử dụng")}{" "}<ArrowUpRight size={15} aria-hidden="true" />
          </a>
        </section>

        <section className="flex items-center justify-center px-6 py-12 sm:px-12">
          <div className="w-full max-w-sm">
            <div className="mb-9 text-center lg:hidden">
              <Brand className="mx-auto h-auto w-full max-w-[285px] object-contain" />
              <p className="mt-4 text-sm leading-6 text-slate-600">{t("Hỗ trợ xếp lịch học gọn hơn, giúp bạn tiết kiệm thời gian sắp xếp và di chuyển đến trường.")}</p>
              <a href={guideHref} className="mt-3 inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-medium text-brand-fg underline underline-offset-4">{t("Hướng dẫn sử dụng")}{" "}<ArrowUpRight size={14} aria-hidden="true" /></a>
            </div>
            <h2 className="page-title">
              {mode === 'login' ? t("Đăng nhập") : t("Tạo tài khoản")}
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              {mode === 'login' ? t("Xem lại môn học và những lịch bạn đã lưu.") : t("Đăng ký để lưu lịch học theo từng học kỳ.")}
            </p>

            {onGoogleAuthenticate && (
              <div className="mt-7">
                <p id="google-sign-in-recommendation" className="mb-3 rounded-lg bg-brand-soft px-3 py-2 text-center text-sm font-semibold leading-5 text-brand-fg">
                  {t("Khuyến khích chọn “Tiếp tục với Google”")}
                </p>
                <button type="button" aria-describedby="google-sign-in-recommendation" className="flex min-h-14 w-full items-center justify-center gap-3 rounded-lg border border-brand bg-brand px-4 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-brand-dark" disabled={Boolean(submitting)} onClick={handleGoogle}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-[#ffffff]" aria-hidden="true">
                    {submitting === 'google' ? <LoaderCircle size={20} className="animate-spin text-brand-fg" /> : <img src="/branding/google.svg" alt="" width="20" height="20" />}
                  </span>
                  {submitting === 'google' ? t("Đang mở…") : t("Tiếp tục với Google")}
                </button>
                {preview && <p className="mt-2 text-xs leading-5 text-slate-500">{t("Ở bản xem thử, nút Google mở tài khoản mẫu, không đăng nhập Google thật.")}</p>}
                <div className="mt-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" />{mode === 'login' ? t("hoặc đăng nhập bằng email") : t("hoặc đăng ký bằng email")}<span className="h-px flex-1 bg-slate-200" /></div>
              </div>
            )}

            {message && <p role="status" className="mt-5 rounded-lg bg-brand-soft p-3 text-sm text-brand-strong">{t(message)}</p>}
            <form className="mt-7 space-y-5" onSubmit={handleSubmit}>
              {mode === 'signup' && (
                <label className="form-field">
                  <span>{t("Họ và tên")}</span>
                  <input required autoComplete="name" value={form.fullName} onChange={(event) => setForm({ ...form, fullName: event.target.value })} placeholder={t("Nguyễn Văn An")} />
                </label>
              )}
              <label className="form-field">
                <span>Email</span>
                <input required type="email" autoComplete="email" value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder="ban@example.com" />
              </label>
              <label className="form-field">
                <span>{t("Mật khẩu")}</span>
                <input required minLength={8} type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder={t("Tối thiểu 8 ký tự")} />
              </label>

              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{t(error)}</p>}

              <button className={`${onGoogleAuthenticate ? 'secondary-button' : 'primary-button'} w-full`} disabled={Boolean(submitting)}>
                {submitting === 'email' ? mode === 'login' ? t("Đang đăng nhập…") : t("Đang tạo tài khoản…") : mode === 'login' ? t("Đăng nhập bằng email") : t("Tạo tài khoản")}
                {submitting === 'email' && <LoaderCircle size={17} className="animate-spin" />}
              </button>
            </form>

            <button disabled={Boolean(submitting)} className="mt-6 min-h-10 w-full text-center text-sm text-slate-600 hover:text-ink" onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); setMessage(''); }}>
              {mode === 'login' ? t("Chưa có tài khoản? Đăng ký") : t("Đã có tài khoản? Đăng nhập")}
            </button>

            <div className="mt-10 flex items-center gap-2 border-t border-slate-200 pt-5 text-xs text-slate-500">
              <Check size={15} className="text-emerald-600" />{t("Môn và lịch học được lưu trong tài khoản của bạn.")}{" "}</div>
          </div>
        </section>
      </div>
    </main>
    </>
  );
}
