import { z } from 'zod';
import { AppError } from './types.js';

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
const periodStartTimePattern = /^(0[7-9]|1[0-7]):00$/;
const periodEndTimePattern = /^(0[7-9]|1[0-7]):50$/;
export const MAX_SECTIONS_PER_COURSE = 100;

export const meetingSchema = z.object({
  dayOfWeek: z.coerce.number().int('Thứ học cần là số nguyên.').min(2, 'Chọn thứ từ thứ 2 đến thứ 7.').max(7, 'Chọn thứ từ thứ 2 đến thứ 7.'),
  startTime: z.string().regex(timePattern, 'Giờ bắt đầu cần có dạng 07:00.'),
  endTime: z.string().regex(timePattern, 'Giờ kết thúc cần có dạng 08:50.'),
}).superRefine((meeting, context) => {
  if (meeting.startTime >= meeting.endTime) {
    context.addIssue({ code: 'custom', message: 'Giờ kết thúc phải sau giờ bắt đầu.' });
  }
  if (meeting.startTime < '07:00' || meeting.endTime > '18:00') {
    context.addIssue({ code: 'custom', message: 'Giờ học phải nằm trong khoảng 07:00–18:00.' });
  }
  if (!periodStartTimePattern.test(meeting.startTime) || !periodEndTimePattern.test(meeting.endTime)) {
    context.addIssue({ code: 'custom', message: 'Giờ học phải tương ứng với tiết 2–12.' });
  }
});

const sectionSchema = z.object({
  code: z.string().trim().min(1, 'Nhập mã lớp, ví dụ L01.').max(30, 'Mã lớp không quá 30 ký tự.').transform((value) => value.toUpperCase()),
  instructor: z.string().trim().max(120, 'Tên giảng viên không quá 120 ký tự.').optional().default(''),
  registeredCount: z.number().int().min(0).max(2_147_483_647).nullish(),
  capacity: z.number().int().positive().max(2_147_483_647).nullish(),
  alreadyRegistered: z.boolean().optional(),
  meetings: z.array(meetingSchema).min(1, 'Thêm ít nhất một buổi học cho lớp.').max(6, 'Mỗi lớp có tối đa 6 buổi học.'),
}).superRefine((section, context) => {
  if ((section.registeredCount == null) !== (section.capacity == null)) {
    context.addIssue({ code: 'custom', message: 'Sĩ số lớp không hợp lệ.' });
  }
});

const courseFields = {
  code: z.string().trim().min(2, 'Mã môn cần ít nhất 2 ký tự.').max(30, 'Mã môn không quá 30 ký tự.').transform((value) => value.toUpperCase()),
  name: z.string().trim().min(2, 'Tên môn cần ít nhất 2 ký tự.').max(150, 'Tên môn không quá 150 ký tự.'),
  sections: z.array(sectionSchema).min(1, 'Thêm ít nhất một lớp cho môn.').max(MAX_SECTIONS_PER_COURSE, `Mỗi môn có tối đa ${MAX_SECTIONS_PER_COURSE} lớp để lựa chọn.`),
};

function requireUniqueSectionCodes(course: { code: string; sections: { code: string }[] }, context: z.RefinementCtx) {
  const codes = course.sections.map((section) => section.code);
  if (new Set(codes).size !== codes.length) {
    context.addIssue({ code: 'custom', message: `${course.code}: mã lớp không được trùng nhau.` });
  }
}

const importedCourseSchema = z.object(courseFields).superRefine(requireUniqueSectionCodes);

export const courseSchema = z.object({
  ...courseFields,
  semester: z.string().trim().toUpperCase().regex(/^HK\d{3}$/, 'Mã học kỳ phải có dạng HK262.'),
}).superRefine(requireUniqueSectionCodes);

export const courseImportSchema = z.object({
  semester: z.string().trim().toUpperCase().regex(/^HK\d{3}$/),
  queriedCourse: importedCourseSchema,
  registeredCourses: z.array(importedCourseSchema).max(30).optional().default([]),
}).superRefine((input, context) => {
  const codes = [input.queriedCourse.code, ...input.registeredCourses.map((course) => course.code)];
  if (new Set(codes).size !== codes.length) {
    context.addIssue({ code: 'custom', message: 'Danh sách vừa nhập có mã môn trùng nhau. Hãy kiểm tra lại.' });
  }
});

export const credentialsSchema = z.object({
  email: z.string().trim().toLowerCase().email('Nhập địa chỉ email hợp lệ.').max(190, 'Địa chỉ email không quá 190 ký tự.'),
  password: z.string().min(8, 'Mật khẩu cần ít nhất 8 ký tự.').max(72, 'Mật khẩu không quá 72 ký tự.'),
});

export const signupSchema = credentialsSchema.extend({
  fullName: z.string().trim().min(2, 'Tên cần ít nhất 2 ký tự.').max(100, 'Tên không quá 100 ký tự.'),
});

export const semesterSchema = z.object({
  name: z.string().trim().toUpperCase().regex(/^HK\d{3}$/, 'Mã học kỳ phải có dạng HK262.'),
});

export const generateSchema = z.object({
  semester: z.string().trim().toUpperCase().regex(/^HK\d{3}$/),
  lockedSectionIds: z.array(z.coerce.number().int().positive()).max(30).optional().default([]),
});

export const scheduleNameSchema = z.object({
  name: z.string().trim().min(2, 'Tên lịch cần ít nhất 2 ký tự.').max(100, 'Tên lịch không quá 100 ký tự.'),
});

export const scheduleSchema = scheduleNameSchema.extend({
  semester: z.string().trim().toUpperCase().regex(/^HK\d{3}$/),
  mode: z.enum(['AUTO', 'MANUAL']),
  sectionIds: z.array(z.coerce.number().int().positive()).min(1).max(30),
});

export type CourseInput = z.infer<typeof courseSchema>;
export type ImportInput = z.infer<typeof courseImportSchema>;
export type ScheduleInput = z.infer<typeof scheduleSchema>;
export type Credentials = z.infer<typeof credentialsSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export function parseOrThrow<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw new AppError(result.error.issues[0]?.message || 'Dữ liệu không hợp lệ.');
  }
  return result.data;
}
