export interface User { id: string | number; email: string; fullName: string }
export interface Semester { id?: number; name: string }
export interface Meeting { id?: number; dayOfWeek: number; startTime: string; endTime: string }
export interface SectionCapacity { registeredCount?: number | null; capacity?: number | null; alreadyRegistered?: boolean }
export interface Section extends SectionCapacity { id: number; courseId: number; courseCode: string; courseName: string; code: string; instructor: string; meetings: Meeting[] }
export interface Course { id: number; code: string; name: string; sections: Section[] }
export interface Metrics { studyDays: number; gapMinutes: number }
export interface Suggestion extends Metrics { rank: number; sections: Section[] }
export interface GenerationResult { suggestions: Suggestion[]; exploredCombinations: number; inspectedNodes?: number; truncated: boolean }
export interface SavedSchedule extends Metrics { id: number; name: string; mode: 'AUTO' | 'MANUAL'; sections: Section[]; createdAt?: string }
export interface ImportSummary { queriedCourse: string; queriedCourseAction: 'created' | 'updated'; importedSections: number; registeredAdded: string[]; registeredSkipped: string[] }
export class AppError extends Error {
  constructor(message: string, public status = 400) { super(message); this.name = 'AppError'; }
}
export function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Đã có lỗi xảy ra. Vui lòng thử lại.'; }
