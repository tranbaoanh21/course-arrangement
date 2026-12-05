import { usePreferences } from '../lib/PreferencesProvider.js';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Semester } from '@planner/shared/types';
import { errorMessage } from '@planner/shared/types';
import { CalendarDays, LoaderCircle, Plus, X } from 'lucide-react';
import { normalizeSemester } from '../utils/semester.js';

export default function SemesterPicker({ semester, semesters, courseCount, onChange, onCreate }: { semester: string; semesters: Semester[]; courseCount: number; onChange: (name: string) => void; onCreate: (name: string) => Promise<void> }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    const dialog = dialogRef.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, [open]);

  async function createSemester(event: FormEvent) {
    event.preventDefault();
    setError('');
    setSaving(true);
    try {
      const normalized = normalizeSemester(name);
      if (semesters.some((item) => item.name === normalized)) {
        throw new Error(t("Bạn đã tạo học kỳ này. Hãy chọn lại trong danh sách học kỳ."));
      }
      await onCreate(normalized);
      setOpen(false);
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 bg-surface pl-3 pr-2 text-sm">
            <CalendarDays size={16} className="text-brand-fg" aria-hidden="true" />
            <span className="hidden text-slate-500 sm:inline">{t("Học kỳ")}</span>
            <select aria-label={t("Chọn học kỳ")} className="min-h-10 bg-transparent py-1 pl-1 pr-2 font-semibold text-slate-900" value={semester} disabled={!semesters.length} onChange={(event) => onChange(event.target.value)}>
              {!semesters.length && <option value="">{t("Chưa có học kỳ")}</option>}
              {semesters.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
            </select>
          </label>
          <button className="secondary-button" onClick={() => { setName(''); setError(''); setOpen(true); }}>
            <Plus size={16} />{" "}{t("Tạo học kỳ")}{" "}</button>
        </div>
        <p className="text-xs text-slate-500">{courseCount}{" "}{t("môn học")}{semester ? ` ${t('trong')} ${semester}` : ''}</p>
      </div>

      {open && (
        <dialog ref={dialogRef} className="semester-dialog m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-surface p-0 text-slate-900 shadow-xl" aria-labelledby="semester-dialog-title" onCancel={(event) => { event.preventDefault(); if (!saving) setOpen(false); }}>
          <form onSubmit={createSemester}>
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-6 py-5">
              <div>
                <h2 id="semester-dialog-title" className="text-lg font-semibold tracking-tight">{t("Tạo học kỳ mới")}</h2>
                <p className="mt-1 text-sm text-slate-500">{t("Bạn muốn xếp lịch cho học kỳ nào?")}</p>
              </div>
              <button type="button" className="icon-button -mr-2 -mt-1" disabled={saving} onClick={() => setOpen(false)} aria-label={t("Đóng hộp thoại")}><X size={18} /></button>
            </div>
            <div className="space-y-4 px-6 py-5">
              <label className="form-field">
                <span>{t("Mã học kỳ")}</span>
                <input autoFocus required maxLength={8} value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Ví dụ: HK262")} autoComplete="off" disabled={saving} />
              </label>
              <p className="text-xs leading-5 text-slate-500">{t("Nhập 262 hoặc HK262 đều được. Môn và lịch của các kỳ trước vẫn được giữ lại.")}</p>
              {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t(error)}</p>}
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
              <button type="button" className="secondary-button" disabled={saving} onClick={() => setOpen(false)}>{t("Hủy")}</button>
              <button type="submit" className="primary-button" disabled={saving}>{saving ? <LoaderCircle size={16} className="animate-spin" /> : <Plus size={16} />}{saving ? t("Đang tạo…") : t("Tạo học kỳ")}</button>
            </div>
          </form>
        </dialog>
      )}
    </>
  );
}
