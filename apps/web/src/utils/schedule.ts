import type { Course, Section, Meeting } from '@planner/shared/types';
import { translate } from '../lib/i18n.js';
import type { Locale } from '../lib/preferences.js';
export const DAYS = [
  { value: 2, short: 'T2', label: 'Thứ 2' },
  { value: 3, short: 'T3', label: 'Thứ 3' },
  { value: 4, short: 'T4', label: 'Thứ 4' },
  { value: 5, short: 'T5', label: 'Thứ 5' },
  { value: 6, short: 'T6', label: 'Thứ 6' },
  { value: 7, short: 'T7', label: 'Thứ 7' },
];

// Khối môn đặc, chữ trắng (tương phản >= 4.8). Không dùng xanh dương: màu đó dành cho hành động.
export const COURSE_COLORS = [
  { bg: '#12805C' },
  { bg: '#B8560B' },
  { bg: '#6D45C7' },
  { bg: '#BE2F63' },
  { bg: '#0C7C8C' },
  { bg: '#8A6D00' },
];

export function buildCourseColors(courses: Pick<Course, 'id'>[]) {
  return new Map(courses.map((course, index) => [course.id, COURSE_COLORS[index % COURSE_COLORS.length]]));
}

export function timeToMinutes(time: string) {
  const [hour, minute] = String(time).split(':').map(Number);
  return hour * 60 + minute;
}

export function periodToStartTime(period: string | number) {
  return `${String(Number(period) + 5).padStart(2, '0')}:00`;
}

export function periodToEndTime(period: string | number) {
  return `${String(Number(period) + 5).padStart(2, '0')}:50`;
}

export function startTimeToPeriod(time: string) {
  return Number(String(time).slice(0, 2)) - 5;
}

export function endTimeToPeriod(time: string) {
  return Number(String(time).slice(0, 2)) - 5;
}

export function meetingsOverlap(left: Meeting, right: Meeting) {
  return Number(left.dayOfWeek) === Number(right.dayOfWeek)
    && timeToMinutes(left.startTime) < timeToMinutes(right.endTime)
    && timeToMinutes(right.startTime) < timeToMinutes(left.endTime);
}

export function sectionHasConflict(section: Section, selectedSections: Section[]) {
  return section.meetings.some((meeting) => selectedSections.some((selected) =>
    selected.id !== section.id
    && selected.meetings.some((otherMeeting) => meetingsOverlap(meeting, otherMeeting)),
  ));
}

export function calculateMetrics(sections: Section[]) {
  const byDay = new Map<number, { start: number; end: number }[]>();
  sections.forEach((section) => {
    section.meetings.forEach((meeting) => {
      const day = Number(meeting.dayOfWeek);
      const meetings = byDay.get(day) || [];
      meetings.push({ start: timeToMinutes(meeting.startTime), end: timeToMinutes(meeting.endTime) });
      byDay.set(day, meetings);
    });
  });
  let gapMinutes = 0;
  byDay.forEach((meetings) => {
    meetings.sort((a, b) => a.start - b.start);
    for (let index = 1; index < meetings.length; index += 1) {
      gapMinutes += Math.max(0, meetings[index].start - meetings[index - 1].end);
    }
  });
  return { studyDays: byDay.size, gapMinutes };
}

export function formatMeeting(meeting: Meeting, locale: Locale = 'vi') {
  const day = DAYS.find((item) => item.value === Number(meeting.dayOfWeek));
  const startPeriod = startTimeToPeriod(meeting.startTime);
  const endPeriod = endTimeToPeriod(meeting.endTime);
  return `${translate(locale, day?.label || '')} · ${translate(locale, 'Tiết')} ${startPeriod}–${endPeriod} · ${meeting.startTime}–${meeting.endTime}`;
}

export function formatMeetingParts(meeting: Meeting, locale: Locale = 'vi') {
  const day = DAYS.find((item) => item.value === Number(meeting.dayOfWeek));
  const startPeriod = startTimeToPeriod(meeting.startTime);
  const endPeriod = endTimeToPeriod(meeting.endTime);
  return {
    day: translate(locale, day?.label || ''),
    periods: `${translate(locale, 'Tiết')} ${startPeriod}–${endPeriod}`,
    time: `${meeting.startTime}–${meeting.endTime}`,
  };
}
