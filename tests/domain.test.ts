import test from 'node:test';
import assert from 'node:assert/strict';
import { applyLockedSections, generateCompactSchedules, sectionConflicts } from '../packages/shared/src/scheduler.js';
import { parseOrThrow, courseImportSchema, courseSchema, scheduleSchema } from '../packages/shared/src/validation.js';
import { createDemoData } from '../apps/web/src/demo/fixtures.js';
import { createDemoRequest } from '../apps/web/src/demo/api.js';
import { normalizeSemester } from '../apps/web/src/utils/semester.js';
import type { Course, Section } from '../packages/shared/src/types.js';
import { coursesForCapacity, hasSectionCapacity, isFullChoice } from '../packages/shared/src/availability.js';
test('scheduler keeps the top three distinct, conflict-free combinations', () => {
  const courses = createDemoData().get('HK262')!.courses;
  const result = generateCompactSchedules(courses);
  assert.equal(result.suggestions.length, 3); assert.equal(result.suggestions[0].studyDays, 2);
  for (const schedule of result.suggestions) assert.equal(schedule.sections.some((section, i) => sectionConflicts(section, schedule.sections.slice(0, i))), false);
  assert.equal(new Set(result.suggestions.map(s => s.sections.map(s => s.id).join(','))).size, 3);
});
test('ranking prioritizes study days only, never gaps between classes', () => {
  const section = (id: number, courseId: number, day: number, start: string, end: string): Section => ({
    id, courseId, courseCode: `CO${courseId}`, courseName: `Môn ${courseId}`, code: `L0${id}`, instructor: '',
    meetings: [{ dayOfWeek: day, startTime: start, endTime: end }],
  });
  const courses: Course[] = [
    { id: 1, code: 'CO1', name: 'Môn 1', sections: [section(1, 1, 2, '07:00', '08:50')] },
    { id: 2, code: 'CO2', name: 'Môn 2', sections: [
      section(6, 2, 3, '07:00', '08:50'), // More days but no gap: must not rank first.
      section(5, 2, 2, '13:00', '14:50'),
      section(4, 2, 2, '11:00', '12:50'),
      section(3, 2, 2, '09:00', '10:50'),
      section(2, 2, 2, '15:00', '16:50'), // Largest gap, but first stable key among equal days.
    ] },
  ];
  const result = generateCompactSchedules(courses);
  assert.deepEqual(result.suggestions.map(s => s.studyDays), [1, 1, 1]);
  assert.deepEqual(result.suggestions.map(s => s.sections.find(s => s.courseId === 2)!.id), [2, 3, 4]);
  assert.ok(result.suggestions[0].gapMinutes > result.suggestions[1].gapMinutes);
  const reversed = generateCompactSchedules(courses.map(c => ({ ...c, sections: [...c.sections].reverse() })));
  assert.deepEqual(reversed.suggestions, result.suggestions);
});
test('locks constrain results and reject overlap, duplicate course and foreign IDs', () => {
  const courses = createDemoData().get('HK262')!.courses;
  const section = courses[0].sections[0];
  assert.ok(generateCompactSchedules(applyLockedSections(courses, [section.id])).suggestions.every(s => s.sections.some(s => s.id === section.id)));
  assert.throws(() => applyLockedSections(courses, [section.id, courses[0].sections[1].id]), /chỉ được khóa một lớp/);
  assert.throws(() => applyLockedSections(courses, [999999]), /không thuộc học kỳ/);
});
test('large searches stop at the configured limit', () => {
  assert.equal(generateCompactSchedules(createDemoData().get('HK262')!.courses, { maxSearchNodes: 1 }).truncated, true);
});
test('capacity options constrain the real scheduler input without dropping courses', () => {
  const courses = createDemoData().get('HK262')!.courses;
  const onlyFull = { ...courses[0], sections: courses[0].sections.filter(isFullChoice) };
  const stillNeeded = coursesForCapacity([onlyFull], 'exclude-full');
  assert.equal(stillNeeded.length, 1);
  assert.deepEqual(stillNeeded[0].sections, []);
  assert.deepEqual(generateCompactSchedules(stillNeeded).suggestions, []);
  assert.ok(generateCompactSchedules(coursesForCapacity([onlyFull], 'include-full')).suggestions.every(s => isFullChoice(s.sections[0])));
  const eligible = coursesForCapacity(courses, 'exclude-full');
  assert.ok(eligible.flatMap(course => course.sections).some(section => section.alreadyRegistered && section.registeredCount === section.capacity));
  assert.ok(eligible.flatMap(course => course.sections).some(section => !hasSectionCapacity(section)));
  assert.ok(generateCompactSchedules(eligible).suggestions.every(s => s.sections.length === courses.length && s.sections.every(section => !isFullChoice(section))));
});
test('capacity metadata survives demo import/read and is optional for old or manual data', async () => {
  const req = createDemoRequest();
  const meeting = { dayOfWeek: 2, startTime: '07:00', endTime: '07:50' };
  const sections = [{ code: 'L01', meetings: [meeting], registeredCount: 40, capacity: 40 }, { code: 'L02', meetings: [meeting] }];
  const course = { semester: 'HK262', code: 'CO9999', name: 'Demo', sections };
  assert.throws(() => parseOrThrow(courseSchema, { ...course, sections: [{ ...sections[0], capacity: undefined }] }), /Sĩ số lớp/);
  await req('/courses/import', { method: 'POST', body: JSON.stringify({ semester: course.semester, queriedCourse: course }) });
  const { courses } = await req('/courses?semester=HK262') as { courses: Course[] };
  const saved = courses.find(item => item.code === course.code)!.sections;
  assert.equal(isFullChoice(saved[0]), true);
  assert.equal(hasSectionCapacity(saved[1]), false);
});
test('semester normalization and validation match', () => {
  assert.equal(normalizeSemester('hk 262'), 'HK262');
  assert.throws(() => parseOrThrow(courseSchema, { semester: 'BAD' }));
  assert.throws(() => parseOrThrow(scheduleSchema, { name: 'ok', mode: 'AUTO', semester: 'BAD', sectionIds: [1] }));
});
test('manual and pasted courses allow 50, 51 and 100 choices, but reject 101', () => {
  for (const count of [50, 51, 100, 101]) {
    const course = { semester: 'HK262', code: 'CO2013', name: 'Hệ cơ sở dữ liệu', sections: Array.from({ length: count }, (_, i) => ({
      code: `L${i + 1}`, meetings: [{ dayOfWeek: 2, startTime: '07:00', endTime: '08:50' }],
    })) };
    const parseCourse = () => parseOrThrow(courseSchema, course);
    const parseImport = () => parseOrThrow(courseImportSchema, { semester: course.semester, queriedCourse: course, registeredCourses: [] });
    if (count > 100) {
      assert.throws(parseCourse, /tối đa 100 lớp/);
      assert.throws(parseImport, /tối đa 100 lớp/);
    } else {
      assert.equal(parseCourse().sections.length, count);
      assert.equal(parseImport().queriedCourse.sections.length, count);
    }
  }
});
test('demo semesters and saved snapshots remain isolated', async () => {
  const req = createDemoRequest();
  const before = await req('/schedules?semester=HK262');
  const courses = createDemoData().get('HK262')!.courses;
  await req(`/courses/${courses[0].id}`, { method: 'DELETE' });
  assert.deepEqual(await req('/schedules?semester=HK262'), before);
  await req('/semesters', { method: 'POST', body: JSON.stringify({ name: 'HK271' }) });
  assert.deepEqual(await req('/courses?semester=HK271'), { courses: [] });
});
test('demo rename persists only the label until the schedule is deleted', async () => {
  const req = createDemoRequest();
  const [schedule] = createDemoData().get('HK262')!.schedules;
  const path = `/schedules/${schedule.id}`;
  await assert.rejects(req(path, { method: 'PATCH', body: JSON.stringify({ name: '  ' }) }), /ít nhất 2 ký tự/);
  assert.deepEqual(await req(path, { method: 'PATCH', body: JSON.stringify({ name: ' Lịch dự phòng ' }) }), {
    schedule: { id: schedule.id, name: 'Lịch dự phòng' },
  });
  assert.deepEqual(await req('/schedules?semester=HK262'), { schedules: [{ ...schedule, name: 'Lịch dự phòng' }] });
  await req(path, { method: 'DELETE' });
  assert.deepEqual(await req('/schedules?semester=HK262'), { schedules: [] });
});
