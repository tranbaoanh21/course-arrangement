import { usePreferences } from '../lib/PreferencesProvider.js';
import { CalendarDays, Trash2 } from 'lucide-react';
import WeekCalendar from './WeekCalendar.js';
import { DEFAULT_SEMESTER } from '../utils/semester.js';
import type { Course, SavedSchedule } from '@planner/shared/types';
import { isFullChoice } from '@planner/shared/availability';

export default function SavedSchedules({ schedules, courses, semester = DEFAULT_SEMESTER, loading, onOpenPlanner, onDelete }: { schedules: SavedSchedule[]; courses: Course[]; semester?: string; loading?: boolean; onOpenPlanner?: () => void; onDelete: (schedule: SavedSchedule) => void }) {
  const { t } = usePreferences();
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
            <details key={schedule.id} className="overflow-hidden rounded-xl border border-slate-200 bg-surface" open={schedules.length === 1}>
              <summary className="flex cursor-pointer list-none items-center gap-4 px-4 py-4 sm:px-5">
                <span className="grid size-10 place-items-center rounded-lg bg-brand-soft text-brand-fg"><CalendarDays size={19} /></span>
                <span className="min-w-0 flex-1">
                  <strong className="block truncate text-sm font-semibold text-ink">{schedule.name}</strong>
                  <small className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <span>{schedule.mode === 'AUTO' ? t("Xếp tự động") : t("Tự chọn lớp")}</span>
                    <span className="font-medium text-ink">{schedule.studyDays}{" "}{t("ngày học")}</span>
                    {schedule.sections.some(isFullChoice) && <span className="font-medium text-amber-800">{t("{0} lớp đầy lúc nhập", [schedule.sections.filter(isFullChoice).length])}</span>}
                  </small>
                </span>
                <button className="icon-button text-slate-400 hover:text-red-600" onClick={(event) => { event.preventDefault(); onDelete(schedule); }} aria-label={t("Xóa lịch")}><Trash2 size={17} /></button>
              </summary>
              <div className="border-t border-slate-200 p-4 sm:p-5">
                <WeekCalendar sections={schedule.sections} courses={courses} compactDays />
              </div>
            </details>
          ))}
        </div>
      )}
    </section>
  );
}
