import { usePreferences } from '../lib/PreferencesProvider.js';
import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, ClipboardPaste, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react';
import { buildCourseColors, formatMeeting } from '../utils/schedule.js';
import { DEFAULT_SEMESTER } from '../utils/semester.js';
import type { Course } from '@planner/shared/types';
import { isFullChoice } from '@planner/shared/availability';
import CapacityBadge from './CapacityBadge.js';

export default function CourseList({ courses, semester = DEFAULT_SEMESTER, onAdd, onImport, onEdit, onDelete }: { courses: Course[]; semester?: string; onAdd: () => void; onImport: () => void; onEdit: (course: Course) => void; onDelete: (course: Course) => void }) {
  const { t, locale } = usePreferences();
  const [expanded, setExpanded] = useState(new Set<number>());
  const [menuCourseId, setMenuCourseId] = useState<number | null>(null);
  const colors = buildCourseColors(courses);

  function toggle(courseId: number) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(courseId)) next.delete(courseId);
      else next.add(courseId);
      return next;
    });
  }

  return (
    <section className="content-panel">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div>
          <h1 className="page-title">{t("Môn học")}{" "}{semester}</h1>
          {courses.length > 0 && <p className="mt-1 text-xs text-slate-500">{t("Sĩ số theo lần nhập gần nhất, không cập nhật trực tiếp.")}</p>}
        </div>
        <div className="flex flex-wrap gap-2 self-start">
          <button className="primary-button" onClick={onImport}><ClipboardPaste size={16} />{" "}{t("Nhập môn")}</button>
          <button className="secondary-button" onClick={onAdd}><Plus size={17} />{" "}{t("Thêm thủ công")}</button>
        </div>
      </div>

      {courses.length === 0 ? (
        <div className="grid min-h-[430px] place-items-center p-8 text-center">
          <div className="max-w-sm">
            <span className="mx-auto grid size-12 place-items-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500"><BookOpen size={22} /></span>
            <h2 className="mt-4 text-lg font-semibold text-ink">{t("Chưa có môn học nào")}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-500">{t("Dán danh sách lớp từ Web đăng kí môn chính thức, hoặc tự thêm môn đầu tiên.")}</p>
            <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
              <button className="primary-button" onClick={onImport}><ClipboardPaste size={16} />{" "}{t("Nhập môn")}</button>
              <button className="secondary-button" onClick={onAdd}><Plus size={17} />{" "}{t("Thêm thủ công")}</button>
            </div>
          </div>
        </div>
      ) : (
        <div className="divide-y divide-slate-200">
          {courses.map((course) => {
            const isExpanded = expanded.has(course.id);
            return (
              <article key={course.id}>
                <div className="flex items-stretch">
                  <h2 className="min-w-0 flex-1">
                    <button type="button" className="flex w-full items-center gap-3 rounded-lg py-4 pl-5 pr-3 text-left transition-colors hover:bg-slate-50 focus-visible:outline-offset-[-3px] sm:pl-7" onClick={() => toggle(course.id)} aria-label={`${isExpanded ? t("Thu gọn") : t("Mở rộng")}: ${course.code} · ${course.name}`} aria-expanded={isExpanded} aria-controls={`course-sections-${course.id}`}>
                      <span className="grid size-10 shrink-0 place-items-center text-slate-500" aria-hidden="true">
                        {isExpanded ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-2 text-sm font-semibold tabular-nums text-ink"><i className="course-swatch" style={{ background: colors.get(course.id)?.bg }} aria-hidden="true" />{course.code}</span>
                          <span className="truncate font-semibold text-ink">{course.name}</span>
                        </span>
                        <span className="mt-1 block text-xs text-slate-500">{course.sections.length}{" "}{t("lớp có thể chọn")}</span>
                      </span>
                    </button>
                  </h2>
                  <div className="flex shrink-0 items-center pr-5 sm:pr-7">
                  <div className="relative">
                    <button className="icon-button" onClick={() => setMenuCourseId(menuCourseId === course.id ? null : course.id)} aria-label={t("Thao tác với môn")}><MoreHorizontal size={19} /></button>
                    {menuCourseId === course.id && (
                      <div className="absolute right-0 top-10 z-20 w-40 rounded-lg border border-slate-200 bg-surface p-1.5 shadow-lg">
                        <button className="menu-item" onClick={() => { onEdit(course); setMenuCourseId(null); }}><Pencil size={15} />{" "}{t("Chỉnh sửa")}</button>
                        <button className="menu-item text-red-600 hover:bg-red-50" onClick={() => { onDelete(course); setMenuCourseId(null); }}><Trash2 size={15} />{" "}{t("Xóa môn")}</button>
                      </div>
                    )}
                  </div>
                  </div>
                </div>

                {isExpanded && (
                  <div id={`course-sections-${course.id}`} className="border-t border-slate-100 bg-slate-50/60 px-5 py-3 sm:pl-[76px] sm:pr-7">
                    <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-surface">
                      {course.sections.map((section) => (
                        <div key={section.id} className={`grid gap-2 px-4 py-3 sm:grid-cols-[minmax(175px,auto)_1fr_1fr] sm:items-center ${isFullChoice(section) ? 'bg-amber-50' : ''}`}>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-semibold text-slate-900">{section.code}</span>
                            <CapacityBadge section={section} />
                          </div>
                          <div className="space-y-1 text-sm text-slate-600">
                            {section.meetings.map((meeting) => <p key={meeting.id}>{formatMeeting(meeting, locale)}</p>)}
                          </div>
                          <p className="text-sm text-slate-500 sm:text-right">{section.instructor || t("Chưa có giảng viên")}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
