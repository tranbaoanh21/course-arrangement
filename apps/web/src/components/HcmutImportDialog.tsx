import { usePreferences } from '../lib/PreferencesProvider.js';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Check, ClipboardPaste, LoaderCircle, Lock, X } from 'lucide-react';
import { isDemo } from '../api.js';
import { isImportableSection, parseHcmutRegistration } from '../utils/hcmutParser.js';
import { changeFullImportSelection, defaultImportSelection, filterImportSections } from '../utils/hcmutImportSelection.js';
import { formatMeeting } from '../utils/schedule.js';
import type { ParsedSection, ParsedCourse, ParsedRegistration } from '../utils/hcmutParser.js';
import type { Course, ImportSummary } from '@planner/shared/types';
import { MAX_SECTIONS_PER_COURSE, type ImportInput } from '@planner/shared/validation';
import { errorMessage } from '@planner/shared/types';

function normalizeCourse(course: ParsedCourse, selectedCodes?: Set<string>, alreadyRegistered = false) {
  return {
    code: course.code,
    name: course.name,
    sections: course.sections
      .filter((section) => !selectedCodes || selectedCodes.has(section.code))
      .map((section) => ({
        code: section.code,
        instructor: section.instructor || '',
        ...(section.capacity > 0 ? { registeredCount: section.registeredCount, capacity: section.capacity } : {}),
        alreadyRegistered: alreadyRegistered || section.alreadyRegistered === true,
        meetings: section.meetings.map(({ dayOfWeek, startTime, endTime }) => ({
          dayOfWeek,
          startTime,
          endTime,
        })),
      })),
  };
}

export default function HcmutImportDialog({ open, courses, semester, onClose, onImport }: { open: boolean; courses: Course[]; semester: string; onClose: () => void; onImport: (input: ImportInput) => Promise<ImportSummary> }) {
  const { t, locale } = usePreferences();
  const dialogRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [rawText, setRawText] = useState('');
  const [parsed, setParsed] = useState<ParsedRegistration | null>(null);
  const [language, setLanguage] = useState('');
  const [campus, setCampus] = useState<string | number>('');
  const [selectedCodes, setSelectedCodes] = useState(new Set<string>());
  const [allowFull, setAllowFull] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    setRawText('');
    setParsed(null);
    setError('');
    setSaving(false);
    window.setTimeout(() => textareaRef.current?.focus(), 0);
    return undefined;
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const previouslyFocused = document.activeElement as HTMLElement | null;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) onClose();
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>(
        'a[href], button:not(:disabled), textarea:not(:disabled), select:not(:disabled), input:not(:disabled)',
      );
      if (!focusable?.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [open, onClose, saving]);

  const availableLanguages = useMemo(() => {
    if (!parsed) return [];
    return [...new Set(parsed.queriedCourse.sections.map((section) => section.language).filter(Boolean))];
  }, [parsed]);

  const availableCampuses = useMemo(() => {
    if (!parsed) return [];
    return [...new Set(parsed.queriedCourse.sections.flatMap((section) => section.campuses))].sort();
  }, [parsed]);

  const missingRegisteredCourses = useMemo(() => {
    if (!parsed) return [];
    const existingCodes = new Set(courses.map((course) => course.code));
    return parsed.registeredCourses.filter(
      (course) => course.code !== parsed.queriedCourse.code && !existingCodes.has(course.code),
    );
  }, [courses, parsed]);

  if (!open) return null;

  const overSectionLimit = selectedCodes.size > MAX_SECTIONS_PER_COURSE;
  const matchingSections = parsed ? filterImportSections(parsed.queriedCourse.sections, language, campus) : [];
  const fullSections = matchingSections.filter((section) => !isImportableSection(section));

  function analyze() {
    setError('');
    try {
      const result = parseHcmutRegistration(rawText);
      const initialLanguage = result.suggestedLanguage || '';
      const initialCampus = result.suggestedCampus || '';
      setParsed(result);
      setLanguage(initialLanguage);
      setCampus(initialCampus);
      setAllowFull(false);
      setSelectedCodes(defaultImportSelection(filterImportSections(result.queriedCourse.sections, initialLanguage, initialCampus)));
    } catch (parseError) {
      setParsed(null);
      setError(errorMessage(parseError));
    }
  }

  function updateFilter(nextLanguage: string, nextCampus: string | number) {
    if (!parsed) return;
    setLanguage(nextLanguage);
    setCampus(nextCampus);
    setSelectedCodes(defaultImportSelection(filterImportSections(parsed.queriedCourse.sections, nextLanguage, nextCampus), allowFull));
    setError('');
  }

  function toggleFullSections(allowed: boolean) {
    setAllowFull(allowed);
    setSelectedCodes(current => changeFullImportSelection(matchingSections, current, allowed));
    setError('');
  }

  function toggleSection(section: ParsedSection) {
    if (!isImportableSection(section, allowFull)) return;
    setSelectedCodes((current) => {
      const next = new Set(current);
      if (next.has(section.code)) next.delete(section.code);
      else next.add(section.code);
      return next;
    });
  }

  async function submitImport() {
    if (!parsed || overSectionLimit) return;
    if (!selectedCodes.size) {
      setError(t("Chọn ít nhất một lớp trước khi thêm vào môn."));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onImport({
        semester,
        queriedCourse: normalizeCourse(parsed.queriedCourse, selectedCodes),
        registeredCourses: missingRegisteredCourses.map((course) => normalizeCourse(course, undefined, true)),
      });
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-overlay/40 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(event) => event.target === event.currentTarget && !saving && onClose()}
    >
      <section
        ref={dialogRef}
        className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-xl bg-surface shadow-2xl sm:rounded-xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hcmut-import-title"
      >
        <header className="flex items-start justify-between border-b border-slate-200 px-5 py-4 sm:px-7 sm:py-5">
          <div>
            <h2 id="hcmut-import-title" className="text-xl font-semibold tracking-[-0.02em] text-ink">{t("Nhập môn")}</h2>
            <p className="mt-1 text-sm text-slate-500">{t("Tìm một môn trên Web đăng kí môn chính thức, sao chép toàn bộ trang rồi dán vào HCMUT Planner.")}</p>
            <a href={`/huong-dan?tab=cach-su-dung${isDemo ? '&demo=1' : ''}#them-mon`} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded text-sm font-medium text-brand-fg underline underline-offset-4">
              <BookOpen size={15} aria-hidden="true" />{t('Xem hướng dẫn nhập môn')}<ArrowUpRight size={14} aria-hidden="true" />
            </a>
          </div>
          <button className="icon-button" disabled={saving} onClick={onClose} aria-label={t("Đóng")}><X size={19} /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-7">
          {!parsed ? (
            <>
              <label className="block">
                <span className="mb-2 block text-sm font-semibold text-slate-800">{t("Nội dung từ Web đăng kí môn chính thức")}</span>
                <textarea
                  ref={textareaRef}
                  className="min-h-64 w-full resize-y rounded-xl border border-slate-300 bg-surface p-4 font-mono text-xs leading-5 text-slate-800 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 hover:border-slate-400 focus:border-brand-line"
                  value={rawText}
                  onChange={(event) => setRawText(event.target.value)}
                  placeholder={t("Tìm môn trên Web đăng kí môn chính thức → chọn toàn bộ trang → sao chép → dán vào HCMUT Planner…")}
                />
              </label>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <p className="font-mono text-sm font-semibold text-brand-fg">{parsed.queriedCourse.code}</p>
                  <h3 className="mt-1 font-semibold text-ink">{parsed.queriedCourse.name}</h3>
                  <p className="mt-1 text-xs text-slate-500">{t("Đọc được")}{" "}{parsed.queriedCourse.sections.length}{" "}{t("lớp · đang chọn")}{" "}{selectedCodes.size}{" "}{t("lớp")}</p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:w-72">
                  <label className="compact-field">
                    <span className="period-label">{t("Ngôn ngữ")}</span>
                    <select value={language} onChange={(event) => updateFilter(event.target.value, campus)}>
                      <option value="">{t("Tất cả")}</option>
                      {availableLanguages.map((item) => <option key={item} value={item}>{item}</option>)}
                    </select>
                  </label>
                  <label className="compact-field">
                    <span className="period-label">{t("Cơ sở")}</span>
                    <select value={campus} onChange={(event) => updateFilter(language, event.target.value)}>
                      <option value="">{t("Tất cả")}</option>
                      {availableCampuses.map((item) => <option key={item} value={item}>{t("Cơ sở")}{" "}{item}</option>)}
                    </select>
                  </label>
                </div>
              </div>

              {fullSections.length > 0 && (
                <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-3 text-sm text-amber-900">
                  <input type="checkbox" className="mt-1 size-4 shrink-0 accent-brand" checked={allowFull} disabled={saving} onChange={(event) => toggleFullSections(event.target.checked)} />
                  <span><strong>{t("Chọn cả lớp đã đầy")}</strong><span className="mt-1 block text-xs leading-5">{t("Tự chọn {0} lớp đầy theo bộ lọc hiện tại. Bạn có thể bỏ chọn lớp không cần.", [fullSections.length])}</span></span>
                </label>
              )}

              {overSectionLimit && <p role="status" className="mt-4 text-sm text-amber-800">{t("Chỉ thêm tối đa {0} lớp mỗi môn. Hãy bỏ chọn {1} lớp hoặc thu hẹp bộ lọc.", [MAX_SECTIONS_PER_COURSE, selectedCodes.size - MAX_SECTIONS_PER_COURSE])}</p>}

              <div className="mt-4 divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200">
                {matchingSections.map((section) => {
                  const importable = isImportableSection(section, allowFull);
                  const selected = selectedCodes.has(section.code);
                  return (
                    <button
                      key={section.code}
                      type="button"
                      className={`flex w-full items-start gap-3 px-4 py-3 text-left transition-colors ${selected ? 'bg-blue-50/70' : 'bg-surface'} ${importable ? 'hover:bg-slate-50' : 'cursor-not-allowed opacity-60'}`}
                      disabled={!importable}
                      aria-pressed={selected}
                      onClick={() => toggleSection(section)}
                    >
                      <span className={`mt-0.5 grid size-5 shrink-0 place-items-center rounded border ${selected ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-surface'}`}>
                        {importable ? selected && <Check size={14} /> : <Lock size={12} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <strong className="text-sm text-ink">{section.code}</strong>
                          <span className="text-xs tabular-nums text-slate-500">{section.capacity > 0 ? `${section.registeredCount}/${section.capacity}` : t("Chưa có sĩ số")}</span>
                          {section.isFull && !section.alreadyRegistered && <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">{t("Đầy lúc nhập")}</span>}
                        </span>
                        <span className="mt-1 block space-y-0.5 text-xs leading-5 text-slate-600">
                          {section.meetings.map((meeting, index) => <span key={`${meeting.dayOfWeek}-${meeting.startTime}-${index}`} className="block">{formatMeeting(meeting, locale)}{meeting.room ? ` · ${meeting.room}` : ''}</span>)}
                        </span>
                        {(section.instructor || section.language || section.campuses.length > 0) && (
                          <span className="mt-1 block text-[11px] text-slate-400">
                            {[section.instructor, section.language && t("Ngôn ngữ {0}", [section.language]), section.campuses.length && t("Cơ sở {0}", [section.campuses.join(', ')])].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
                {!matchingSections.length && <p className="bg-surface px-4 py-8 text-center text-sm text-slate-500">{t("Không có lớp phù hợp với bộ lọc này.")}</p>}
              </div>

              {missingRegisteredCourses.length > 0 && (
                <div className="mt-5 rounded-xl border border-slate-200 p-4">
                  <p className="text-sm font-semibold text-slate-900">{t("Thêm cả các môn bạn đã đăng ký")}</p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">{t("Những môn dưới đây chưa có trong danh sách. Các lớp bạn đã đăng ký sẽ được thêm cùng lúc.")}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {missingRegisteredCourses.map((course) => (
                      <span key={course.code} className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700">
                        <strong className="font-mono text-brand-fg">{course.code}</strong> · {course.sections.map((section) => section.code).join(', ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {parsed.warnings.length > 0 && (
                <details className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-600">
                  <summary className="cursor-pointer font-semibold text-slate-700">{parsed.warnings.length}{" "}{t("mục cần kiểm tra lại")}</summary>
                  <ul className="mt-2 list-disc space-y-1 pl-5">{parsed.warnings.map((warning) => <li key={t(warning)}>{t(warning)}</li>)}</ul>
                </details>
              )}
            </>
          )}

          {error && <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">{t(error)}</p>}
        </div>

        <footer className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-surface px-5 py-4 sm:flex-row sm:justify-between sm:px-7">
          <div>{parsed && <button type="button" className="secondary-button w-full sm:w-auto" disabled={saving} onClick={() => { setParsed(null); setError(''); }}>{t("Dán lại nội dung")}</button>}</div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <button type="button" className="secondary-button" disabled={saving} onClick={onClose}>{t("Hủy")}</button>
            {!parsed ? (
              <button type="button" className="primary-button" disabled={!rawText.trim()} onClick={analyze}><ClipboardPaste size={16} />{" "}{t("Xem danh sách lớp")}</button>
            ) : (
              <button type="button" className="primary-button" disabled={saving || !selectedCodes.size || overSectionLimit} onClick={submitImport}>
                {saving ? <LoaderCircle className="animate-spin" size={16} /> : <Check size={16} />}
                {saving ? t("Đang thêm…") : t("Thêm {0} lớp", [selectedCodes.size])}
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
