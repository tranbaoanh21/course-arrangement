import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LoaderCircle, X } from 'lucide-react';
import { errorMessage, type SavedSchedule } from '@planner/shared/types';
import { parseOrThrow, scheduleNameSchema } from '@planner/shared/validation';
import { usePreferences } from '../lib/PreferencesProvider.js';

export default function RenameScheduleDialog({ schedule, onSave, onClose }: {
  schedule: SavedSchedule;
  onSave: (id: number, name: string) => Promise<void>;
  onClose: () => void;
}) {
  const { t } = usePreferences();
  const [name, setName] = useState(schedule.name);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    input.current?.focus();
    input.current?.select();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setSaving(true);
    try {
      const validated = parseOrThrow(scheduleNameSchema, { name });
      await onSave(schedule.id, validated.name);
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl border border-slate-200 bg-surface p-0 text-ink shadow-xl backdrop:bg-overlay/40 backdrop:backdrop-blur-[1px]"
      aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); if (!saving) onClose(); }}
    >
      <form onSubmit={submit}>
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <h2 id={titleId} className="text-lg font-semibold tracking-tight">{t("Đổi tên phương án")}</h2>
          <button type="button" className="icon-button -mr-2" disabled={saving} onClick={onClose} aria-label={t("Đóng hộp thoại")}><X size={18} aria-hidden="true" /></button>
        </div>
        <div className="space-y-3 px-5 py-5 sm:px-6">
          <label className="form-field">
            <span>{t("Tên phương án")}</span>
            <input ref={input} required maxLength={100} autoComplete="off" readOnly={saving} value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{t(error)}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:px-6">
          <button type="button" className="secondary-button" disabled={saving} onClick={onClose}>{t("Hủy")}</button>
          <button type="submit" className="primary-button" disabled={saving || name.trim() === schedule.name}>
            {saving && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
            {saving ? t("Đang lưu…") : t("Lưu thay đổi")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
