import { generateCompactSchedules } from '@planner/shared/scheduler';
import type { Course, SavedSchedule, SectionCapacity } from '@planner/shared/types';
export interface DemoWorkspace { courses: Course[]; schedules: SavedSchedule[] }

export const DEMO_USER = { id: 1, fullName: 'Sinh viên Bách khoa', email: 'sinhvien@example.com' };

// Synthetic schedules for the local preview, not HCMUT registration data.
const sampleCourses: { code: string; name: string; sections: { code: string; meetings: [number, string, string][] }[] }[] = [
  { code: 'CO2013', name: 'Hệ cơ sở dữ liệu', sections: [
    { code: 'L01_L01', meetings: [[2, '07:00', '08:50'], [4, '13:00', '14:50']] },
    { code: 'L02_L02', meetings: [[3, '09:00', '10:50'], [5, '13:00', '14:50']] },
    { code: 'L03_L03', meetings: [[2, '09:00', '10:50'], [4, '13:00', '14:50']] },
  ] },
  { code: 'CO3093', name: 'Mạng máy tính', sections: [
    { code: 'L01_L01', meetings: [[2, '09:00', '10:50'], [4, '15:00', '16:50']] },
    { code: 'L02_L02', meetings: [[3, '07:00', '08:50'], [5, '15:00', '16:50']] },
  ] },
  { code: 'CO2003', name: 'Cấu trúc dữ liệu và giải thuật', sections: [
    { code: 'L01', meetings: [[2, '13:00', '14:50']] },
    { code: 'L02', meetings: [[3, '13:00', '14:50']] },
  ] },
  { code: 'SP1035', name: 'Chủ nghĩa xã hội khoa học', sections: [
    { code: 'L03', meetings: [[4, '07:00', '08:50']] },
    { code: 'L04', meetings: [[5, '07:00', '08:50']] },
  ] },
  { code: 'SP1007', name: 'Pháp luật đại cương', sections: [
    { code: 'L05', meetings: [[4, '09:00', '10:50']] },
    { code: 'L06', meetings: [[5, '09:00', '10:50']] },
  ] },
];

const demoCapacities: Record<string, SectionCapacity> = {
  'CO2013:L01_L01': { registeredCount: 39, capacity: 40 },
  'CO2013:L02_L02': { registeredCount: 40, capacity: 40 },
  'CO2013:L03_L03': { registeredCount: 41, capacity: 40 },
  'CO3093:L01_L01': { registeredCount: 32, capacity: 40 },
  'CO3093:L02_L02': { registeredCount: 37, capacity: 40 },
  'CO2003:L01': { registeredCount: 19, capacity: 40 },
  'SP1035:L03': { registeredCount: 40, capacity: 40, alreadyRegistered: true },
  'SP1007:L05': { registeredCount: 31, capacity: 40 },
};

function makeCourses(base: number, count: number): Course[] {
  return sampleCourses.slice(0, count).map((course, index) => {
    const id = base + index * 100;
    return { ...course, id, sections: course.sections.map((section, sectionIndex) => {
      const sectionId = id + sectionIndex + 1;
      return {
        ...section, ...demoCapacities[`${course.code}:${section.code}`], id: sectionId, courseId: id, courseCode: course.code, courseName: course.name,
        instructor: '',
        meetings: section.meetings.map(([dayOfWeek, startTime, endTime], meetingIndex) => ({ id: sectionId * 10 + meetingIndex, dayOfWeek, startTime, endTime })),
      };
    }) };
  });
}

export function createDemoData(): Map<string, DemoWorkspace> {
  return new Map(['HK262', 'HK261', 'HK252', 'HK241'].map((name, index) => {
    const courses = makeCourses((index + 1) * 1000, index < 2 ? 5 : 3);
    const first = generateCompactSchedules(courses).suggestions[0];
    return [name, {
      courses,
      schedules: [{ id: 100000 + index, name: 'Lịch học đã chọn', mode: 'AUTO' as const, studyDays: first.studyDays, gapMinutes: first.gapMinutes, sections: structuredClone(first.sections) }],
    }];
  }));
}
