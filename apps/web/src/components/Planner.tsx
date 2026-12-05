import { usePreferences } from '../lib/PreferencesProvider.js';
import { useMemo, useRef, useState } from 'react';
import { ArrowLeft, CalendarDays, Check, ChevronDown, LoaderCircle, Lock, LockOpen, MousePointerClick, Plus, Save, Sparkles } from 'lucide-react';
import Toast from './Toast.js';
import WeekCalendar from './WeekCalendar.js';
import { DAYS, buildCourseColors, calculateMetrics, formatMeetingParts, sectionHasConflict } from '../utils/schedule.js';
import { DEFAULT_SEMESTER } from '../utils/semester.js';
import type { Course, Section, GenerationResult, Suggestion } from '@planner/shared/types';
import { coursesForCapacity, isFullChoice, type CapacityFilter } from '@planner/shared/availability';
import type { ScheduleInput } from '@planner/shared/validation';
import { errorMessage } from '@planner/shared/types';
import CapacityBadge from './CapacityBadge.js';

function WeekStrip({ sections }: { sections: Section[] }) {
  const busy = new Set(sections.flatMap((section) => section.meetings.map((meeting) => Number(meeting.dayOfWeek))));
  return (
    <span className="week-strip" aria-hidden="true">
      {DAYS.map((day) => <i key={day.value} className={`week-cell ${busy.has(day.value) ? 'busy' : ''}`} />)}
    </span>
  );
}

export default function Planner({ courses, semester = DEFAULT_SEMESTER, onAddCourse, onGenerate, onSave }: { courses: Course[]; semester?: string; onAddCourse: () => void; onGenerate: (courses: Course[], ids: number[]) => Promise<GenerationResult>; onSave: (input: Omit<ScheduleInput, 'semester'>) => Promise<void> }) {
  const { t, locale } = usePreferences();
  const [mode, setMode] = useState('auto');
  const [capacityFilter, setCapacityFilter] = useState<CapacityFilter>('exclude-full');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [manualSections, setManualSections] = useState<Section[]>([]);
  const [lockedIds, setLockedIds] = useState<number[]>([]);
  const [locksChanged, setLocksChanged] = useState(false);
  const [view, setView] = useState('pick');
  const [runId, setRunId] = useState(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  const eligibleCourses = useMemo(() => coursesForCapacity(courses, capacityFilter), [courses, capacityFilter]);
  const missingCourse = eligibleCourses.some(course => !course.sections.length);

  const shownSections = mode === 'auto' ? suggestions[activeSuggestion]?.sections || [] : manualSections;
  const selectedFullCount = shownSections.filter(isFullChoice).length;
  const metrics = mode === 'auto'
    ? suggestions[activeSuggestion] || { studyDays: 0, gapMinutes: 0 }
    : calculateMetrics(manualSections);

  const selectedByCourse = useMemo(() => new Map(shownSections.map((section) => [section.courseId, section.id])), [shownSections]);

  const colors = useMemo(() => buildCourseColors(courses), [courses]);

  // Chỉ giữ khóa của những lớp còn tồn tại trong danh sách môn hiện tại.
  const lockedSections = useMemo(
    () => eligibleCourses.flatMap((course) => course.sections).filter((section) => lockedIds.includes(section.id)),
    [eligibleCourses, lockedIds],
  );
  const lockedCourseIds = useMemo(() => new Set(lockedSections.map((section) => section.courseId)), [lockedSections]);

  // Trên màn hình nhỏ, chỉ một khung hiện tại một lúc; cuộn tới đầu khung mới (chừa chỗ cho thanh điều hướng dính).
  function showView(next: string) {
    setView(next);
    if (window.matchMedia('(max-width: 1023px)').matches) {
      requestAnimationFrame(() => gridRef.current?.scrollIntoView({ block: 'start' }));
    }
  }

  async function generate() {
    if (!eligibleCourses.length || missingCourse || generating) return;
    setGenerating(true);
    setNotice('');
    try {
      const result = await onGenerate(eligibleCourses, lockedSections.map((section) => section.id));
      setLocksChanged(false);
      setSuggestions(result.suggestions);
      setActiveSuggestion(0);
      setRunId((current) => current + 1);
      if (result.suggestions.length) showView('schedule');
      if (!result.suggestions.length) setNotice(t("Chưa tìm được lịch không trùng giờ. Thử thêm lớp khác cho một vài môn hoặc bỏ bớt lớp đã khóa."));
      else if (result.truncated) setNotice(t("Danh sách có quá nhiều cách chọn lớp nên chưa thể thử hết. Đây là những phương án tốt nhất trong phần đã kiểm tra."));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setGenerating(false);
    }
  }

  function changeCapacityFilter(next: CapacityFilter) {
    if (next === capacityFilter || generating || saving) return;
    const allowed = new Set(coursesForCapacity(courses, next).flatMap(course => course.sections.map(section => section.id)));
    const removed = lockedIds.some(id => !allowed.has(id)) || manualSections.some(section => !allowed.has(section.id));
    setCapacityFilter(next);
    setLockedIds(current => current.filter(id => allowed.has(id)));
    setManualSections(current => current.filter(section => allowed.has(section.id)));
    setSuggestions([]);
    setActiveSuggestion(0);
    setLocksChanged(false);
    setView('pick');
    setNotice(removed ? t("Đã bỏ lớp đầy đang chọn hoặc đang khóa.") : '');
  }

  function chooseManualSection(course: Course, section: Section) {
    setNotice('');
    const otherSections = manualSections.filter((item) => item.courseId !== course.id);
    if (manualSections.some((item) => item.id === section.id)) {
      setManualSections(otherSections);
      return;
    }
    if (sectionHasConflict(section, otherSections)) {
      const conflict = otherSections.find((selected) => sectionHasConflict(section, [selected]));
      setNotice(t("{0} · {1} trùng giờ với {2} · {3}.", [course.code, section.code, conflict?.courseCode, conflict?.code]));
      return;
    }
    setManualSections([...otherSections, section]);
  }

  function toggleLock(course: Course, section: Section) {
    setNotice('');
    if (lockedIds.includes(section.id)) {
      setLockedIds((current) => current.filter((id) => id !== section.id));
    } else {
      const conflict = lockedSections
        .filter((item) => item.courseId !== course.id)
        .find((item) => sectionHasConflict(section, [item]));
      if (conflict) {
        setNotice(t("{0} · {1} trùng giờ với {2} · {3} đã khóa.", [course.code, section.code, conflict.courseCode, conflict.code]));
        return;
      }
      const sameCourse = new Set(course.sections.map((item) => item.id));
      setLockedIds((current) => [...current.filter((id) => !sameCourse.has(id)), section.id]);
    }
    if (suggestions.length) setLocksChanged(true);
  }

  function clearLocks() {
    setLockedIds([]);
    if (suggestions.length) setLocksChanged(true);
  }

  async function saveCurrent() {
    if (!shownSections.length || (mode === 'auto' && locksChanged)) return;
    setSaving(true);
    setNotice('');
    try {
      await onSave({
        name: mode === 'auto' ? t("Phương án {0}", [activeSuggestion + 1]) : t("Lịch tự chọn"),
        mode: mode === 'auto' ? 'AUTO' : 'MANUAL',
        sectionIds: shownSections.map((section) => section.id),
      });
      setNotice(t("Đã lưu lịch. Bạn có thể xem lại trong “Lịch đã lưu”."));
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  const emptyState = !courses.length
    ? {
      title: t("Chưa có môn để xếp"),
      body: t("Thêm môn và các lớp bạn muốn học để bắt đầu xếp lịch."),
      action: <button className="primary-button mt-4" onClick={onAddCourse}><Plus size={16} />{" "}{t("Thêm môn")}</button>,
    }
    : mode === 'auto' && missingCourse
      ? {
        title: t("Chưa đủ lớp để xếp"),
        body: t("Một số môn không còn lớp phù hợp. Hãy nhập thêm lớp hoặc bật cho phép lớp đầy để xếp dự phòng."),
        action: null,
      }
    : mode === 'auto'
      ? {
        title: t("Thử xếp lịch cho kỳ này"),
        body: t("Nhận tối đa ba lịch không trùng giờ, ưu tiên ít ngày lên trường."),
        action: (
          <button className="primary-button mt-4" disabled={generating} onClick={generate}>
            {generating ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />}
            {generating ? t("Đang xếp lịch…") : t("Gợi ý lịch")}
          </button>
        ),
      }
      : {
        title: t("Chưa chọn lớp nào"),
        body: t("Chọn một lớp trong danh sách để xem trên lịch. Nếu trùng giờ, bạn sẽ được báo trước khi thêm."),
        action: null,
      };

  return (
    <section className="content-panel overflow-hidden">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-5 sm:px-7 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="page-title">{t("Xếp lịch")}{" "}{semester}</h1>
          {mode === 'manual' && <p className="page-subtitle">{t("Chọn từng lớp và xem lịch thay đổi ngay bên dưới.")}</p>}
        </div>
        <div className="segment-control" role="group" aria-label={t("Chế độ xếp lịch")}>
          <button aria-pressed={mode === 'auto'} className={mode === 'auto' ? 'active' : ''} onClick={() => { setMode('auto'); setNotice(''); setView('pick'); }}><Sparkles size={16} aria-hidden="true" />{" "}{t("Xếp tự động")}</button>
          <button aria-pressed={mode === 'manual'} className={mode === 'manual' ? 'active' : ''} onClick={() => { setMode('manual'); setNotice(''); setView('pick'); }}><MousePointerClick size={16} aria-hidden="true" />{" "}{t("Tự chọn lớp")}</button>
        </div>
      </div>

      <div ref={gridRef} className="grid scroll-mt-20 grid-cols-1 lg:min-h-[730px] lg:grid-cols-[300px_minmax(0,1fr)]">
        <aside className={`${view === 'pick' ? '' : 'hidden'} min-w-0 bg-slate-50/60 lg:block lg:border-r lg:border-slate-200`}>
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5">
            <div>
              <h2 className="text-sm font-semibold text-ink">{t("Môn và lớp")}</h2>
              <p className="mt-0.5 text-xs text-slate-500">{courses.length}{" "}{t("môn trong học kỳ")}</p>
            </div>
            <button className="icon-button" onClick={onAddCourse} aria-label={t("Thêm môn")}><Plus size={18} /></button>
          </div>

          {courses.length > 0 && <div className="border-b border-slate-200 px-4 py-3">
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1" role="group" aria-label={t("Lọc lớp theo sĩ số")}>
              {(['exclude-full', 'include-full'] as const).map(filter => (
                <button key={filter} type="button" disabled={generating || saving} aria-pressed={capacityFilter === filter}
                  className={`min-h-11 rounded-md px-1.5 py-1 text-xs font-semibold ${capacityFilter === filter ? 'bg-surface text-brand-fg shadow-sm' : 'text-slate-600 hover:bg-slate-100'}`}
                  onClick={() => changeCapacityFilter(filter)}>
                  {filter === 'exclude-full' ? t("Bỏ lớp đầy") : t("Cho phép lớp đầy")}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-4 text-slate-500">{t("Sĩ số theo lần nhập gần nhất, không cập nhật trực tiếp.")}</p>
          </div>}

          {mode === 'auto' && courses.length > 0 && (
            lockedSections.length > 0 ? (
              <div className="lock-bar">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink"><Lock size={13} aria-hidden="true" />{" "}{t("Đã khóa")}{" "}{lockedSections.length}{" "}{t("lớp")}</span>
                <button className="font-semibold text-brand-fg hover:underline" onClick={clearLocks}>{t("Bỏ khóa tất cả")}</button>
              </div>
            ) : (
              <div className="lock-hint">
                <span className="lock-hint-icon"><Lock size={15} aria-hidden="true" /></span>
                <p><strong>{t("Đã chốt một lớp?")}</strong>{t("Nhấn vào lớp để khóa. Lớp này sẽ được giữ trong mọi phương án.")}</p>
              </div>
            )
          )}

          <div className="lg:max-h-[590px] lg:overflow-y-auto">
            {courses.length === 0 ? (
              <div className="px-3 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">{t("Chưa có lớp nào")}</p>
                <p className="mt-1 text-xs leading-5 text-slate-500">{t("Thêm môn và các lớp có thể đăng ký để bắt đầu.")}</p>
                <button className="secondary-button mx-auto mt-4" onClick={onAddCourse}><Plus size={15} />{" "}{t("Thêm môn")}</button>
              </div>
            ) : eligibleCourses.map((course) => (
              <details key={course.id} className="course-picker" open>
                <summary>
                  <span><strong><i className="course-swatch" style={{ background: colors.get(course.id)?.bg }} aria-hidden="true" />{course.code}</strong><small title={course.name}>{course.name}</small></span>
                  <ChevronDown size={16} />
                </summary>
                <div className="pb-2">
                  {!course.sections.length && <p className="px-4 py-2 text-xs font-medium text-amber-800">{t("Không còn lớp phù hợp với bộ lọc.")}</p>}
                  {course.sections.map((section) => {
                    const selected = selectedByCourse.get(course.id) === section.id;
                    const locked = mode === 'auto' && lockedIds.includes(section.id);
                    const excluded = mode === 'auto' && !locked && lockedCourseIds.has(course.id);
                    const ownChoice = mode === 'manual' ? selected : locked;
                    const contextSections = mode === 'manual' ? manualSections : lockedSections;
                    const conflict = ownChoice ? null : contextSections.filter((item) => item.courseId !== course.id).find((item) => sectionHasConflict(section, [item]));
                    return (
                      <button
                        key={section.id}
                        className={`section-choice ${selected ? 'selected' : ''} ${locked ? 'locked' : ''} ${excluded ? 'excluded' : ''} ${isFullChoice(section) && !selected && !locked ? 'bg-amber-50' : ''}`}
                        aria-pressed={mode === 'auto' ? locked : selected}
                        onClick={() => (mode === 'manual' ? chooseManualSection(course, section) : toggleLock(course, section))}
                      >
                        <span className="selection-mark">{selected && <Check size={13} />}</span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><strong>{section.code}</strong><CapacityBadge section={section} /></span>
                          {section.meetings.map((meeting) => {
                            const parts = formatMeetingParts(meeting, locale);
                            return (
                              <span key={meeting.id || `${meeting.dayOfWeek}-${meeting.startTime}`} className="meeting-line">
                                <span>{parts.day}</span><span>{parts.periods}</span><span>{parts.time}</span>
                              </span>
                            );
                          })}
                          {conflict && <span className="conflict-note">{t("Trùng với")}{" "}{conflict.courseCode} {conflict.code}</span>}
                          {mode === 'auto' && <span className="sr-only">{locked ? t("Đã khóa. Nhấn để bỏ khóa.") : t("Nhấn để khóa lớp này.")}</span>}
                        </span>
                        {mode === 'auto' && (locked ? <Lock className="section-lock" size={15} aria-hidden="true" /> : <LockOpen className="section-lock" size={15} aria-hidden="true" />)}
                      </button>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>

          <div className="hidden border-t border-slate-200 p-4 lg:block">
            {mode === 'auto' ? (
              <button className="primary-button w-full" disabled={!courses.length || missingCourse || generating} onClick={generate}>
                {generating ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />}
                {generating ? t("Đang xếp lịch…") : t("Gợi ý lịch")}
              </button>
            ) : (
              <p className="text-xs leading-5 text-slate-500">{t("Nhấn vào một lớp để thêm vào lịch. Chọn lớp khác của cùng môn để thay thế.")}</p>
            )}
          </div>
        </aside>

        <div className={`${view === 'schedule' ? '' : 'hidden'} min-w-0 lg:block`}>
          <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5 lg:min-h-[84px]">
            {mode === 'auto' && suggestions.length > 0 ? (
              <div className="option-cards" role="group" aria-label={t("Các phương án xếp lịch")}>
                {suggestions.map((suggestion, index) => {
                  const fullCount = suggestion.sections.filter(isFullChoice).length;
                  return (
                  <button
                    key={suggestion.rank}
                    className={`option-card ${activeSuggestion === index ? 'active' : ''}`}
                    aria-pressed={activeSuggestion === index}
                    onClick={() => setActiveSuggestion(index)}
                  >
                    <span className="option-card-title">{t("Phương án")}{" "}{index + 1}</span>
                    <WeekStrip sections={suggestion.sections} />
                    <span className="option-card-meta"><strong>{suggestion.studyDays}{" "}{t("ngày lên trường")}</strong></span>
                    {fullCount > 0 && <span className="text-[11px] font-medium text-amber-800">{t("{0} lớp đầy lúc nhập", [fullCount])}</span>}
                  </button>
                ); })}
              </div>
            ) : (
              <div>
                <p className="text-sm font-semibold text-ink">{mode === 'manual' ? t("Lịch tự chọn") : t("Thời khóa biểu")}</p>
                <p className="mt-0.5 text-xs text-slate-500">{t("Tiết 2–12, từ Thứ 2 đến Thứ 7")}</p>
              </div>
            )}

            <div className="flex items-center gap-3">
              {shownSections.length > 0 && !(mode === 'auto' && suggestions.length > 0) && (
                <p className="whitespace-nowrap text-xs">
                  <strong className="font-semibold text-ink">{metrics.studyDays}{" "}{t("ngày học")}</strong>
                </p>
              )}
              <div className="hidden lg:block">
                <button className="secondary-button" disabled={!shownSections.length || saving || (mode === 'auto' && locksChanged)} onClick={saveCurrent}>
                  <Save size={15} /> {saving ? t("Đang lưu…") : t("Lưu lịch")}
                </button>
              </div>
            </div>
          </div>

          {mode === 'auto' && locksChanged && suggestions.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-blue-100 bg-brand-soft px-4 py-2.5 text-sm text-ink sm:px-5">
              <span>{t("Bạn vừa thay đổi lựa chọn khóa lớp. Chọn “Gợi ý lại” để cập nhật lịch trước khi lưu.")}</span>
              <button className="secondary-button min-h-9" disabled={generating} onClick={generate}>{t("Gợi ý lại")}</button>
            </div>
          )}

          {selectedFullCount > 0 && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900 sm:px-5">{t("Lịch dự phòng: có {0} lớp đầy lúc nhập. Hãy kiểm tra lại trên Web đăng kí môn chính thức.", [selectedFullCount])}</p>}

          <div className="relative p-4 sm:p-5">
            <WeekCalendar key={`${mode}-${runId}-${activeSuggestion}`} sections={shownSections} courses={courses} lockedIds={mode === 'auto' ? lockedIds : []} compactDays={mode === 'auto'} animate={mode === 'auto'} />
            {!shownSections.length && (
              <div className="empty-veil">
                <div className="empty-card">
                  <h2 className="text-base font-semibold text-ink">{emptyState.title}</h2>
                  <p className="mt-1.5 text-sm leading-6 text-slate-600">{emptyState.body}</p>
                  {emptyState.action}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {courses.length > 0 && (
        <div className="mobile-action-bar lg:hidden">
          {view === 'pick' ? (
            mode === 'auto' ? (
              <button className="primary-button w-full" disabled={missingCourse || generating} onClick={generate}>
                {generating ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />}
                {generating ? t("Đang xếp lịch…") : t("Gợi ý lịch")}
              </button>
            ) : (
              <button className="primary-button w-full" disabled={!manualSections.length} onClick={() => showView('schedule')}>
                <CalendarDays size={17} /> {manualSections.length ? t("Xem lịch ({0} lớp)", [manualSections.length]) : t("Chọn lớp để xem lịch")}
              </button>
            )
          ) : (
            <div className="flex gap-2">
              <button className="secondary-button" onClick={() => showView('pick')}>
                <ArrowLeft size={16} /> {mode === 'auto' ? t("Môn và lớp") : t("Chọn lớp")}
              </button>
              <button className="primary-button flex-1" disabled={!shownSections.length || saving || (mode === 'auto' && locksChanged)} onClick={saveCurrent}>
                <Save size={16} /> {saving ? t("Đang lưu…") : t("Lưu lịch")}
              </button>
            </div>
          )}
        </div>
      )}

      {notice && <Toast message={notice} onClose={() => setNotice('')} />}
    </section>
  );
}
