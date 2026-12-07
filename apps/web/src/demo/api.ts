import { applyLockedSections, generateCompactSchedules, getScheduleMetrics, sectionConflicts } from '@planner/shared/scheduler';
import { courseImportSchema, courseSchema, generateSchema, parseOrThrow, scheduleNameSchema, scheduleSchema } from '@planner/shared/validation';
import { createDemoData, DEMO_USER } from './fixtures.js';
import { normalizeSemester } from '../utils/semester.js';
import type { Course } from '@planner/shared/types';
import type { CourseInput } from '@planner/shared/validation';

export function createDemoRequest() {
  const data = createDemoData();
  let signedIn = true;
  let nextId = 200000;

  function fail(message: string, status = 400): never {
    throw Object.assign(new Error(message), { status });
  }

  function semesterData(name: string | null) {
    name ||= 'HK261';
    if (!data.has(name)) data.set(name, { courses: [], schedules: [] });
    return data.get(name)!;
  }

  function makeCourse(input: Omit<CourseInput, 'semester'>, id = nextId++): Course {
    return {
      id, code: input.code, name: input.name,
      sections: input.sections.map((section) => ({
        ...section, id: nextId++, courseId: id, courseCode: input.code, courseName: input.name,
        meetings: section.meetings.map((meeting) => ({ ...meeting, id: nextId++ })),
      })),
    };
  }

  return async function demoRequest(path: string, options: RequestInit = {}): Promise<unknown> {
    const url = new URL(path, 'http://preview.local');
    const method = options.method || 'GET';
    const body = typeof options.body === 'string' ? JSON.parse(options.body) : {};
    const resource = url.pathname;
    let result;

    if (resource === '/auth/logout') { signedIn = false; return null; }
    if (['/auth/login', '/auth/signup', '/auth/google'].includes(resource)) {
      signedIn = true;
      return { user: { ...DEMO_USER } };
    }
    if (!signedIn) fail('Bạn cần đăng nhập.', 401);
    if (resource === '/auth/me') return { user: { ...DEMO_USER } };

    if (resource === '/semesters') {
      if (method === 'GET') return { semesters: [...data.keys()].sort().reverse().map((name) => ({ name })) };
      const name = normalizeSemester(body.name);
      if (data.has(name)) fail('Học kỳ này đã tồn tại.', 409);
      semesterData(name);
      return { semester: { name } };
    }

    if (resource === '/courses' && method === 'GET') {
      result = { courses: semesterData(url.searchParams.get('semester')).courses };
    } else if (resource === '/courses/import') {
      const input = parseOrThrow(courseImportSchema, body);
      const workspace = semesterData(input.semester);
      const index = workspace.courses.findIndex((course) => course.code === input.queriedCourse.code);
      const queriedCourseAction = index < 0 ? 'created' : 'updated';
      const course = makeCourse(input.queriedCourse, index < 0 ? undefined : workspace.courses[index].id);
      if (index < 0) workspace.courses.push(course); else workspace.courses[index] = course;
      const registeredAdded: string[] = [];
      const registeredSkipped: string[] = [];
      for (const registered of input.registeredCourses) {
        if (workspace.courses.some((item) => item.code === registered.code)) registeredSkipped.push(registered.code);
        else { workspace.courses.push(makeCourse(registered)); registeredAdded.push(registered.code); }
      }
      result = { courses: workspace.courses, summary: { queriedCourse: course.code, queriedCourseAction, importedSections: course.sections.length, registeredAdded, registeredSkipped } };
    } else if (resource === '/courses' && method === 'POST') {
      const input = parseOrThrow(courseSchema, body);
      const workspace = semesterData(input.semester);
      if (workspace.courses.some((course) => course.code === input.code)) fail('Mã môn đã tồn tại trong học kỳ này.', 409);
      const course = makeCourse(input);
      workspace.courses.push(course);
      result = { course };
    } else if (/^\/courses\/\d+$/.test(resource)) {
      const id = Number(resource.split('/').pop());
      const workspace = [...data.values()].find((item) => item.courses.some((course) => course.id === id));
      if (!workspace) fail('Không tìm thấy môn học.', 404);
      if (method === 'DELETE') workspace.courses = workspace.courses.filter((course) => course.id !== id);
      else {
        const input = parseOrThrow(courseSchema, body);
        if (workspace.courses.some((course) => course.id !== id && course.code === input.code)) fail('Mã môn đã tồn tại.', 409);
        const course = makeCourse(input, id);
        workspace.courses = workspace.courses.map((item) => item.id === id ? course : item);
        result = { course };
      }
    } else if (resource === '/schedules/generate') {
      const input = parseOrThrow(generateSchema, body);
      const courses = semesterData(input.semester).courses;
      if (!courses.length) fail('Hãy thêm ít nhất một môn học trước.');
      result = generateCompactSchedules(applyLockedSections(courses, input.lockedSectionIds));
    } else if (resource === '/schedules' && method === 'GET') {
      result = { schedules: semesterData(url.searchParams.get('semester')).schedules };
    } else if (resource === '/schedules' && method === 'POST') {
      const input = parseOrThrow(scheduleSchema, body);
      const workspace = semesterData(input.semester);
      const ids = new Set(input.sectionIds);
      const sections = workspace.courses.flatMap((course) => course.sections).filter((section) => ids.has(section.id));
      if (sections.length !== ids.size) fail('Một hoặc nhiều lớp không thuộc học kỳ này.');
      if (new Set(sections.map((section) => section.courseId)).size !== sections.length) fail('Chỉ chọn một lớp cho mỗi môn.');
      if (sections.some((section, index) => sectionConflicts(section, sections.slice(0, index)))) fail('Các lớp đã chọn bị trùng giờ.');
      const schedule = { ...input, id: nextId++, sections: structuredClone(sections), ...getScheduleMetrics(sections) };
      workspace.schedules.unshift(schedule);
      result = { schedule };
    } else if (/^\/schedules\/\d+$/.test(resource) && (method === 'DELETE' || method === 'PATCH')) {
      const id = Number(resource.split('/').pop());
      const workspace = [...data.values()].find((item) => item.schedules.some((schedule) => schedule.id === id));
      if (!workspace) fail('Không tìm thấy lịch.', 404);
      if (method === 'DELETE') {
        workspace.schedules = workspace.schedules.filter((schedule) => schedule.id !== id);
      } else {
        const { name } = parseOrThrow(scheduleNameSchema, body);
        workspace.schedules = workspace.schedules.map((schedule) => schedule.id === id ? { ...schedule, name } : schedule);
        result = { schedule: { id, name } };
      }
    } else fail('Không tìm thấy thao tác trong bản xem thử.', 404);

    return result ? structuredClone(result) : null;
  };
}

export const demoRequest = createDemoRequest();
