import { useEffect, useId, useRef, useState } from 'react';
import { usePreferences } from '../lib/PreferencesProvider.js';
import { CalendarDays, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import RenameScheduleDialog from './RenameScheduleDialog.js';
import WeekCalendar from './WeekCalendar.js';
import { DEFAULT_SEMESTER } from '../utils/semester.js';
import type { Course, SavedSchedule } from '@planner/shared/types';
import { isFullChoice } from '@planner/shared/availability';

function ScheduleActions({ schedule, onRename, onDelete }: { schedule: SavedSchedule; onRename: () => void; onDelete: () => void }) {
  const { t } = usePreferences();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    function dismiss(event: PointerEvent) {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  function choose(action: () => void) {
    trigger.current?.focus();
    setOpen(false);
    action();
  }

  return (
    <div
      ref={root}
      className="absolute right-3 top-3 sm:right-4"
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.preventDefault();
          trigger.current?.focus();
          setOpen(false);
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        className={`icon-button ${open ? 'bg-slate-100 text-ink' : ''}`}
        aria-label={t("Thao tác với lịch {0}", [schedule.name])}
        aria-expanded={open}
        aria-controls={menuId}
        onClick={(event) => { event.currentTarget.focus(); setOpen((value) => !value); }}
      >
        <MoreHorizontal size={19} aria-hidden="true" />
      </button>
      <div id={menuId} hidden={!open} className="absolute right-0 top-full z-20 mt-1 w-max rounded-lg border border-slate-200 bg-surface p-1 shadow-lg">
        <button type="button" className="menu-item" onClick={() => choose(onRename)}><Pencil size={15} aria-hidden="true" />{t("Đổi tên phương án")}</button>
        <button type="button" className="menu-item hover:bg-red-50" onClick={() => choose(onDelete)}>
          <Trash2 size={15} className="text-red-600" aria-hidden="true" /><span className="text-red-600">{t("Xóa lịch")}</span>
        </button>
      </div>
    </div>
  );
}

export default function SavedSchedules({ schedules, courses, semester = DEFAULT_SEMESTER, loading, onOpenPlanner, onRename, onDelete }: { schedules: SavedSchedule[]; courses: Course[]; semester?: string; loading?: boolean; onOpenPlanner?: () => void; onRename: (id: number, name: string) => Promise<void>; onDelete: (schedule: SavedSchedule) => void }) {
  const { t } = usePreferences();
  const [renaming, setRenaming] = useState<SavedSchedule | null>(null);
  return (
    <section className="content-panel">
      <div className="border-b border-slate-200 px-5 py-5 sm:px-7">
        <h1 className="page-title">{t("Lịch đã lưu")}</h1>
        <p className="page-subtitle">{t("Những lịch bạn đã lưu cho")}{" "}{semester}.</p>
      </div>

      {loading ? (
        <div className="p-8 text-sm text-slate-500">{t("Đang tải lịch…")}</div>
      ) : schedules.length === 0 ? (
        <div className="grid min-h-[390px] place-items-center p-8 text-center">
          <div>
            <span className="mx-auto grid size-12 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500"><CalendarDays size={22} /></span>
            <h2 className="mt-4 text-lg font-semibold text-ink">{t("Chưa lưu lịch nào")}</h2>
            <p className="mx-auto mt-2 max-w-xs text-sm leading-6 text-slate-500">{t("Sau khi xếp lịch, chọn “Lưu lịch” để lần sau có thể xem lại ở đây.")}</p>
            {onOpenPlanner && <button className="primary-button mt-5" onClick={onOpenPlanner}>{t("Xếp lịch")}</button>}
          </div>
        </div>
      ) : (
        <div className="space-y-4 bg-slate-50/60 p-4 sm:p-6">
          {schedules.map((schedule) => (
            <article key={schedule.id} className="relative rounded-xl border border-slate-200 bg-surface">
              <details open={schedules.length === 1}>
                <summary className="flex cursor-pointer list-none items-center gap-4 rounded-xl py-4 pl-4 pr-16 sm:pl-5">
                  <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand-fg"><CalendarDays size={19} /></span>
                  <span className="min-w-0 flex-1">
                    <strong className="block truncate text-sm font-semibold text-ink">{schedule.name}</strong>
                    <small className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                      <span>{schedule.mode === 'AUTO' ? t("Xếp tự động") : t("Tự chọn lớp")}</span>
                      <span className="font-medium text-ink">{schedule.studyDays}{" "}{t("ngày học")}</span>
                      {schedule.sections.some(isFullChoice) && <span className="font-medium text-amber-800">{t("{0} lớp đầy lúc nhập", [schedule.sections.filter(isFullChoice).length])}</span>}
                    </small>
                  </span>
                </summary>
                <div className="border-t border-slate-200 p-4 sm:p-5">
                  <WeekCalendar sections={schedule.sections} courses={courses} compactDays />
                </div>
              </details>
              <ScheduleActions schedule={schedule} onRename={() => setRenaming(schedule)} onDelete={() => onDelete(schedule)} />
            </article>
          ))}
        </div>
      )}
      {renaming && <RenameScheduleDialog schedule={renaming} onSave={onRename} onClose={() => setRenaming(null)} />}
    </section>
  );
}
