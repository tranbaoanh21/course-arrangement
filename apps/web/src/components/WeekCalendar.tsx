import { usePreferences } from '../lib/PreferencesProvider.js';
import { Lock } from 'lucide-react';
import type { Course, Section } from '@planner/shared/types';
import { DAYS, COURSE_COLORS, buildCourseColors, timeToMinutes } from '../utils/schedule.js';

const START_MINUTES = 7 * 60;
const END_MINUTES = 18 * 60;
// Mỗi hàng là một tiết: tiết 2 bắt đầu lúc 07:00, tiết 12 kết thúc lúc 17:50.
const FIRST_HOUR = 7;
const ROW_HOURS = Array.from({ length: 11 }, (_, index) => FIRST_HOUR + index);

// compactDays: ngày không có lớp thu thành cột mỏng để lịch gọn trông gọn thật.
// animate: các khối rơi vào đúng tiết khi người dùng vừa tạo hoặc đổi phương án.
export default function WeekCalendar({ sections = [], courses = [], lockedIds = [], compactDays = false, animate = false }: { sections?: Section[]; courses?: Course[]; lockedIds?: number[]; compactDays?: boolean; animate?: boolean }) {
  const { t } = usePreferences();
  const colorByCourse = buildCourseColors([...courses, ...sections.map(section => ({ id: section.courseId })).filter(section => !courses.some(course => course.id === section.id))]);
  const busyDays = new Set(sections.flatMap((section) => section.meetings.map((meeting) => Number(meeting.dayOfWeek))));
  const collapse = compactDays && busyDays.size > 0;
  const isCollapsed = (day: { value: number }) => collapse && !busyDays.has(day.value);
  const columns = DAYS.map((day) => (isCollapsed(day) ? 'var(--day-collapsed)' : 'var(--day-active)')).join(' ');
  let eventIndex = 0;

  return (
    <div className="calendar-scroll">
      <div className="calendar-shell" style={{ gridTemplateColumns: `var(--axis-width) ${columns}` }}>
        <div className="calendar-corner" />
        {DAYS.map((day) => (
          <div key={day.value} className={`calendar-day-heading ${isCollapsed(day) ? 'collapsed' : ''}`}>
            <span>{t(day.short)}</span>
            {!isCollapsed(day) && <small>{t(day.label)}</small>}
          </div>
        ))}

        <div className="calendar-time-axis">
          {ROW_HOURS.map((hour) => (
            <div key={hour} className="calendar-period" style={{ top: `${(hour * 60 - START_MINUTES)}px` }}>
              <strong>{t("Tiết")}{" "}{hour - 5}</strong>
              <span>{String(hour).padStart(2, '0')}:00</span>
            </div>
          ))}
        </div>

        {DAYS.map((day) => {
          const dayEvents = sections.flatMap((section) =>
            section.meetings
              .filter((meeting) => Number(meeting.dayOfWeek) === day.value)
              .map((meeting) => ({ section, meeting })),
          );
          return (
            <div key={day.value} className={`calendar-day-column ${isCollapsed(day) ? 'collapsed' : ''}`}>
              {ROW_HOURS.map((hour) => <div key={hour} className="calendar-hour-line" style={{ top: `${(hour - FIRST_HOUR) * 60}px` }} />)}
              {dayEvents.map(({ section, meeting }) => {
                const top = timeToMinutes(meeting.startTime) - START_MINUTES;
                const height = timeToMinutes(meeting.endTime) - timeToMinutes(meeting.startTime);
                const color = colorByCourse.get(section.courseId) || COURSE_COLORS[0];
                const delay = eventIndex * 40;
                eventIndex += 1;
                return (
                  <div
                    key={`${section.id}-${meeting.id || `${meeting.dayOfWeek}-${meeting.startTime}`}`}
                    className={`calendar-event ${animate ? 'settle' : ''}`}
                    style={{ top: `${top}px`, height: `${height}px`, background: color.bg, animationDelay: `${delay}ms` }}
                    title={[`${section.courseCode} · ${section.courseName}`, `${section.code} · ${meeting.startTime}–${meeting.endTime}`, section.instructor].filter(Boolean).join('\n')}
                  >
                    {lockedIds.includes(section.id) && <Lock className="calendar-lock" size={12} aria-label={t("Lớp đã khóa")} />}
                    <strong>{section.courseCode}</strong>
                    {height >= 100 && section.courseName && <em>{section.courseName}</em>}
                    <span>{section.code}</span>
                    {height >= 54 && <small>{meeting.startTime}–{meeting.endTime}</small>}
                  </div>
                );
              })}
            </div>
          );
        })}
        <div className="sr-only">{t("Lịch hiển thị từ")}{" "}{START_MINUTES}{" "}{t("đến")}{" "}{END_MINUTES}{" "}{t("phút trong ngày.")}</div>
      </div>
    </div>
  );
}
