import { AppError, type Course, type GenerationResult, type Meeting, type Metrics, type Section } from './types.js';
const DEFAULT_MAX_COMBINATIONS = 250_000;

export function timeToMinutes(value: string) {
  const [hours, minutes] = String(value).slice(0, 5).split(':').map(Number);
  return hours * 60 + minutes;
}

export function meetingsOverlap(left: Meeting, right: Meeting) {
  if (Number(left.dayOfWeek) !== Number(right.dayOfWeek)) return false;
  return (
    timeToMinutes(left.startTime) < timeToMinutes(right.endTime) &&
    timeToMinutes(right.startTime) < timeToMinutes(left.endTime)
  );
}

export function sectionConflicts(section: Pick<Section, 'meetings'>, selectedSections: Pick<Section, 'meetings'>[]) {
  const selectedMeetings = selectedSections.flatMap((item) => item.meetings);
  return section.meetings.some((meeting) =>
    selectedMeetings.some((selected) => meetingsOverlap(meeting, selected)),
  );
}

export function getScheduleMetrics(sections: Pick<Section, 'meetings'>[]): Metrics {
  const byDay = new Map<number, { start: number; end: number }[]>();

  for (const section of sections) {
    for (const meeting of section.meetings) {
      const day = Number(meeting.dayOfWeek);
      const items = byDay.get(day) || [];
      items.push({
        start: timeToMinutes(meeting.startTime),
        end: timeToMinutes(meeting.endTime),
      });
      byDay.set(day, items);
    }
  }

  let gapMinutes = 0;
  for (const meetings of byDay.values()) {
    meetings.sort((a, b) => a.start - b.start);
    for (let index = 1; index < meetings.length; index += 1) {
      gapMinutes += Math.max(0, meetings[index].start - meetings[index - 1].end);
    }
  }

  return { studyDays: byDay.size, gapMinutes };
}

function badRequest(message: string) {
  return new AppError(message);
}

// Khóa cứng một lớp cho mỗi môn: các môn còn lại sẽ được xếp quanh những lớp này.
export function applyLockedSections(courses: Course[], lockedSectionIds: number[] = []): Course[] {
  const ids = [...new Set(lockedSectionIds.map(Number))];
  if (!ids.length) return courses;

  const owners = new Map<number, { course: Course; section: Section }>();
  for (const course of courses) {
    for (const section of course.sections) owners.set(Number(section.id), { course, section });
  }

  const locked: { course: Course; section: Section }[] = [];
  const lockedCourses = new Set<Course>();
  for (const id of ids) {
    const found = owners.get(id);
    if (!found) throw badRequest('Có lớp bị khóa không thuộc học kỳ này. Hãy tải lại trang rồi thử lại.');
    if (lockedCourses.has(found.course)) {
      throw badRequest(`${found.section.courseCode || found.course.code}: chỉ được khóa một lớp cho mỗi môn.`);
    }
    lockedCourses.add(found.course);
    locked.push(found);
  }

  locked.forEach((current, index) => {
    const clash = locked.slice(0, index).find((other) => sectionConflicts(current.section, [other.section]));
    if (clash) {
      throw badRequest(
        `${current.section.courseCode} · ${current.section.code} trùng giờ với ${clash.section.courseCode} · ${clash.section.code}. Hãy bỏ khóa một trong hai lớp.`,
      );
    }
  });

  const lockedByCourse = new Map(locked.map(({ course, section }) => [course, section]));
  return courses.map((course) => { const section = lockedByCourse.get(course); return section ? { ...course, sections: [section] } : course; });
}

type Candidate = Metrics & { key: string; sections: Section[] };
function compareSchedules(left: Candidate, right: Candidate) {
  if (left.studyDays !== right.studyDays) return left.studyDays - right.studyDays;
  // Khi cùng số ngày học, giữ thứ tự ổn định; không ưu tiên khoảng trống giữa các buổi.
  return left.key.localeCompare(right.key);
}

export function generateCompactSchedules(courses: Course[], options: { maxSearchNodes?: number; maxCombinations?: number } = {}): GenerationResult {
  if (!Array.isArray(courses) || courses.length === 0) {
    return { suggestions: [], exploredCombinations: 0, truncated: false };
  }

  if (courses.some((course) => !Array.isArray(course.sections) || course.sections.length === 0)) {
    return { suggestions: [], exploredCombinations: 0, truncated: false };
  }

  const maxSearchNodes = options.maxSearchNodes || options.maxCombinations || DEFAULT_MAX_COMBINATIONS;
  const orderedCourses = [...courses].sort((a, b) => a.sections.length - b.sections.length);
  const candidates: Candidate[] = [];
  let exploredCombinations = 0;
  let inspectedNodes = 0;
  let truncated = false;

  function visit(courseIndex: number, selectedSections: Section[]) {
    inspectedNodes += 1;
    if (inspectedNodes > maxSearchNodes) {
      truncated = true;
      return;
    }

    if (courseIndex === orderedCourses.length) {
      exploredCombinations += 1;
      const metrics = getScheduleMetrics(selectedSections);
      const normalizedSections = [...selectedSections].sort((a, b) => a.courseCode.localeCompare(b.courseCode));
      candidates.push({
        ...metrics,
        key: normalizedSections.map((section) => section.id).join('-'),
        sections: normalizedSections,
      });
      candidates.sort(compareSchedules);
      if (candidates.length > 3) candidates.pop();
      return;
    }

    for (const section of orderedCourses[courseIndex].sections) {
      if (!sectionConflicts(section, selectedSections)) {
        visit(courseIndex + 1, [...selectedSections, section]);
      }
      if (truncated) return;
    }
  }

  visit(0, []);
  return {
    suggestions: candidates.map(({ key, ...schedule }, index) => ({
      rank: index + 1,
      ...schedule,
    })),
    exploredCombinations,
    inspectedNodes,
    truncated,
  };
}
