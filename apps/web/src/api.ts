import { AppError, type Course, type ImportSummary, type SavedSchedule, type Semester, type User } from '@planner/shared/types';
import { credentialsSchema, signupSchema, parseOrThrow, type CourseInput, type Credentials, type ImportInput, type ScheduleInput, type SignupInput } from '@planner/shared/validation';
import { getSupabase, toAppUser } from './lib/supabase.js';
import { generateInWorker } from './lib/generate.js';
import { authErrorMessage } from './lib/authMessages.js';
export const isDemo = import.meta.env.DEV && new URLSearchParams(window.location.search).get('demo') === '1';
export const isGoogleAuthEnabled = isDemo || import.meta.env.VITE_GOOGLE_AUTH_ENABLED === 'true';
export interface AuthResult { user: User | null; message?: string }
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  if (isDemo) {
    const { demoRequest } = await import('./demo/api.js');
    return await demoRequest(path, options) as T;
  }
  const { data: { session }, error } = await getSupabase().auth.getSession();
  if (error || !session) throw new AppError('Bạn cần đăng nhập lại.', 401);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, { ...options, signal: options.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(20_000)]) : AbortSignal.timeout(20_000), credentials: 'omit', headers: { 'Content-Type': 'application/json', ...options.headers, Authorization: `Bearer ${session.access_token}` } });
  } catch {
    throw new AppError('Chưa kết nối được với máy chủ. Kiểm tra mạng rồi thử lại.', 503);
  }
  if (response.status === 204) return undefined as T;
  if (!response.headers.get('content-type')?.includes('application/json')) throw new AppError('Máy chủ chưa sẵn sàng. Vui lòng thử lại sau.', 503);
  const data = await response.json().catch(() => { throw new AppError('Máy chủ chưa sẵn sàng. Vui lòng thử lại sau.', 503); }) as { message?: string };
  if (!response.ok) throw new AppError(data.message || 'Không thể hoàn tất yêu cầu.', response.status);
  return data as T;
}
const post = (input: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(input) });
export const api = {
  me: async (): Promise<{ user: User }> => {
    if (isDemo) return request('/auth/me');
    const { data, error } = await getSupabase().auth.getUser();
    if (error || !data.user) throw new AppError('Bạn cần đăng nhập.', 401);
    return { user: toAppUser(data.user) };
  },
  signup: async (input: SignupInput): Promise<AuthResult> => {
    if (isDemo) return request('/auth/signup', post(input));
    const form = parseOrThrow(signupSchema, input);
    const { data, error } = await getSupabase().auth.signUp({ email: form.email, password: form.password, options: { data: { full_name: form.fullName }, emailRedirectTo: `${window.location.origin}/auth/callback` } });
    if (error) throw new AppError(authErrorMessage(error, 'signup', { googleAvailable: isGoogleAuthEnabled }), error.status ?? 400);
    return data.session && data.user ? { user: toAppUser(data.user) } : { user: null, message: 'Kiểm tra email và nhấn vào liên kết xác nhận để hoàn tất đăng ký. Nếu đã có tài khoản, bạn có thể đăng nhập.' };
  },
  login: async (input: Credentials): Promise<AuthResult> => {
    if (isDemo) return request('/auth/login', post(input));
    const { data, error } = await getSupabase().auth.signInWithPassword(parseOrThrow(credentialsSchema, input));
    if (error) throw new AppError(authErrorMessage(error, 'login'), error.status ?? 400);
    return { user: toAppUser(data.user) };
  },
  googleLogin: async (): Promise<AuthResult> => {
    if (isDemo) return request('/auth/google', post({}));
    if (!isGoogleAuthEnabled) throw new AppError('Đăng nhập Google hiện chưa bật. Bạn có thể dùng email và mật khẩu.');
    const { error } = await getSupabase().auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/auth/callback`, queryParams: { prompt: 'select_account' } } });
    if (error) throw new AppError(authErrorMessage(error, 'google'), error.status ?? 400);
    return { user: null };
  },
  logout: async (): Promise<void> => {
    if (isDemo) return request('/auth/logout', post({}));
    const { error } = await getSupabase().auth.signOut();
    if (error) throw new AppError(authErrorMessage(error, 'logout'), error.status ?? 400);
  },
  getSemesters: () => request<{ semesters: Semester[] }>('/semesters'),
  createSemester: (name: string) => request<{ semester: Semester }>('/semesters', post({ name })),
  getCourses: (semester: string) => request<{ courses: Course[] }>(`/courses?semester=${encodeURIComponent(semester)}`),
  createCourse: (input: CourseInput) => request<{ course: Course }>('/courses', post(input)),
  importCourses: (input: ImportInput) => request<{ courses: Course[]; summary: ImportSummary }>('/courses/import', post(input)),
  updateCourse: (id: number, input: CourseInput) => request<{ course: Course }>(`/courses/${id}`, { ...post(input), method: 'PUT' }),
  deleteCourse: (id: number) => request<void>(`/courses/${id}`, { method: 'DELETE' }),
  generateSchedules: async (courses: Course[], lockedSectionIds: number[] = []) => {
    if (!courses.length) throw new AppError('Hãy thêm ít nhất một môn học trước.');
    return generateInWorker(courses, lockedSectionIds);
  },
  getSchedules: (semester: string) => request<{ schedules: SavedSchedule[] }>(`/schedules?semester=${encodeURIComponent(semester)}`),
  saveSchedule: (input: ScheduleInput) => request<{ schedule: SavedSchedule }>('/schedules', post(input)),
  renameSchedule: (id: number, name: string) => request<{ schedule: Pick<SavedSchedule, 'id' | 'name'> }>(`/schedules/${id}`, { ...post({ name }), method: 'PATCH' }),
  deleteSchedule: (id: number) => request<void>(`/schedules/${id}`, { method: 'DELETE' }),
};
