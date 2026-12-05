export const DEFAULT_SEMESTER = '';

import type { Semester } from '@planner/shared/types';
export function normalizeSemester(value: string) {
  const code = String(value).trim().toUpperCase().replace(/^HK\s*/, '');
  if (!/^\d{3}$/.test(code)) {
    throw new Error('Nhập mã học kỳ gồm 3 chữ số, ví dụ 262 hoặc HK262.');
  }
  return `HK${code}`;
}

export function sortSemesters(semesters: Semester[]) {
  return [...semesters].sort((left, right) => right.name.localeCompare(left.name));
}
