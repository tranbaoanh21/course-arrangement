import express, { type ErrorRequestHandler, type Request, type RequestHandler } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppError, type Course, type SavedSchedule } from '@planner/shared/types';
import { isPrivilegedKey } from '@planner/shared/keys';
import { courseImportSchema, courseSchema, parseOrThrow, scheduleNameSchema, scheduleSchema, semesterSchema } from '@planner/shared/validation';
import type { Settings } from './config.js';
import { timeoutFetch } from './upstream.js';

export type { Settings } from './config.js';
interface Context { userId: string; db: SupabaseClient }
export type Authenticate = (token: string) => Promise<Context>;
function fromDatabase(error: { code?: string; message?: string }): never {
  if (error.code === 'P0001') throw new AppError('Đã đạt giới hạn lưu dữ liệu. Hãy xóa bớt mục không dùng rồi thử lại.', 409);
  const status = error.code === '23505' ? 409 : error.code === 'P0002' ? 404 : ['23514', '22023', '22P02', '23503'].includes(error.code ?? '') ? 400 : error.code === '42501' ? 403 : 503;
  const message = status === 409 ? 'Mã môn hoặc học kỳ đã tồn tại.' : status === 503 ? 'Chưa thể kết nối dữ liệu. Vui lòng thử lại.' : ['22023', 'P0002'].includes(error.code ?? '') ? error.message || 'Dữ liệu không hợp lệ.' : 'Dữ liệu không hợp lệ hoặc bạn không có quyền thực hiện thao tác này.';
  throw new AppError(message, status);
}
function id(req: Request): number {
  const value = Number(req.params.id);
  if (!Number.isSafeInteger(value) || value <= 0) throw new AppError('ID không hợp lệ.');
  return value;
}
function semester(req: Request): string { return parseOrThrow(semesterSchema, { name: req.query.semester }).name; }
export function createApp(settings: Settings, authenticate?: Authenticate) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', settings.trustProxy ?? false);
  app.use(helmet());
  app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
  app.use((req, res, next) => {
    const requestId = randomUUID();
    res.set('X-Request-Id', requestId);
    if (settings.logRequests) {
      const start = performance.now();
      res.on('finish', () => console.log(JSON.stringify({ event: 'request', requestId, method: req.method, route: req.route?.path ?? 'unmatched', status: res.statusCode, durationMs: Math.round(performance.now() - start) })));
    }
    next();
  });
  // Workers handle origin and throttling at the fetch boundary, before the HTTP adapter.
  if (settings.runtime !== 'worker') app.use(cors({
    origin(origin, done) {
      if (!origin || settings.corsOrigins?.includes(origin)) done(null, Boolean(origin));
      else done(new AppError('Nguồn truy cập chưa được cho phép.', 403));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    exposedHeaders: ['X-Request-Id', 'RateLimit', 'Retry-After'],
    credentials: false,
    maxAge: 600,
  }));
  app.get('/api/health', (_req, res) => res.json({ status: 'ok', runtime: settings.runtime ?? 'node' }));
  if (settings.runtime !== 'worker') app.use('/api', rateLimit({
    windowMs: settings.rateWindowMs ?? 60_000,
    limit: settings.rateLimit ?? 120,
    standardHeaders: 'draft-8', legacyHeaders: false,
    handler: (_req, res) => res.status(429).json({ message: 'Bạn đang thao tác quá nhanh. Vui lòng thử lại sau.' }),
  }));
  const verify: Authenticate = authenticate ?? (async (token) => {
    if (!settings.SUPABASE_URL || !settings.SUPABASE_PUBLISHABLE_KEY) throw new AppError('Chưa cấu hình kết nối Supabase.', 503);
    if (isPrivilegedKey(settings.SUPABASE_PUBLISHABLE_KEY)) throw new AppError('API yêu cầu publishable key, không phải secret key.', 503);
    const db = createClient(settings.SUPABASE_URL, settings.SUPABASE_PUBLISHABLE_KEY, {
      global: { headers: { Authorization: `Bearer ${token}` }, fetch: timeoutFetch(settings.upstreamTimeoutMs ?? 8000) },
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await db.auth.getUser(token);
    if (error && (!error.status || error.status >= 500 || error.status === 429 || error.name === 'AuthRetryableFetchError')) throw new AppError('Dịch vụ đăng nhập chưa sẵn sàng. Vui lòng thử lại sau.', 503);
    if (error || !data.user) throw new AppError('Phiên đăng nhập không hợp lệ hoặc đã hết hạn.', 401);
    return { userId: data.user.id, db };
  });
  app.use('/api', (async (req, res, next) => {
    const match = req.headers.authorization?.match(/^Bearer\s+(\S+)$/i);
    if (!match) throw new AppError('Bạn cần đăng nhập.', 401);
    res.locals.context = await verify(match[1]);
    next();
  }) satisfies RequestHandler);
  // Authenticate first; do not decompress attacker-controlled request bodies.
  app.use(express.json({ limit: '500kb', inflate: false }));

  // Authenticated dependency probe. Public liveness must not depend on Supabase.
  app.get('/api/ready', async (_req, res) => {
    const { db } = res.locals.context as Context;
    const { error } = await db.from('semesters').select('id').limit(1);
    if (error) fromDatabase(error);
    res.json({ status: 'ok', dependencies: { auth: 'ok', database: 'ok' } });
  });

  app.get('/api/semesters', async (_req, res) => {
    const { db, userId } = res.locals.context as Context;
    const { data, error } = await db.from('semesters').select('id,name').eq('user_id', userId).order('name', { ascending: false });
    if (error) fromDatabase(error);
    res.json({ semesters: data });
  });
  app.post('/api/semesters', async (req, res) => {
    const { name } = parseOrThrow(semesterSchema, req.body);
    const { db, userId } = res.locals.context as Context;
    const { data, error } = await db.from('semesters').insert({ name, user_id: userId }).select('id,name').single();
    if (error) fromDatabase(error);
    res.status(201).json({ semester: data });
  });
  app.get('/api/courses', async (req, res) => {
    const { db } = res.locals.context as Context;
    const { data, error } = await db.rpc('planner_courses', { p_semester: semester(req) });
    if (error) fromDatabase(error);
    res.json({ courses: data as Course[] });
  });
  app.post('/api/courses/import', async (req, res) => {
    const input = parseOrThrow(courseImportSchema, req.body);
    const { db } = res.locals.context as Context;
    const { data, error } = await db.rpc('planner_import', { p_input: input });
    if (error) fromDatabase(error);
    res.json(data);
  });
  const writeCourse: RequestHandler = async (req, res) => {
    const input = parseOrThrow(courseSchema, req.body);
    const { db } = res.locals.context as Context;
    const { data, error } = await db.rpc('planner_write_course', { p_input: input, p_id: req.method === 'PUT' ? id(req) : null });
    if (error) fromDatabase(error);
    res.status(req.method === 'POST' ? 201 : 200).json({ course: data });
  };
  app.post('/api/courses', writeCourse);
  app.put('/api/courses/:id', writeCourse);
  app.delete('/api/courses/:id', async (req, res) => {
    const courseId = id(req);
    const { db, userId } = res.locals.context as Context;
    const { data, error } = await db.from('courses').delete().eq('id', courseId).eq('user_id', userId).select('id');
    if (error) fromDatabase(error);
    if (!data?.length) throw new AppError('Không tìm thấy môn học.', 404);
    res.status(204).end();
  });
  app.get('/api/schedules', async (req, res) => {
    const { db, userId } = res.locals.context as Context;
    const { data: sem, error: semError } = await db.from('semesters').select('id').eq('user_id', userId).eq('name', semester(req)).maybeSingle();
    if (semError) fromDatabase(semError);
    if (!sem) { res.json({ schedules: [] }); return; }
    const { data, error } = await db.from('schedules').select('id,name,mode,study_days,gap_minutes,sections,created_at').eq('user_id', userId).eq('semester_id', sem.id).order('created_at', { ascending: false });
    if (error) fromDatabase(error);
    res.json({ schedules: (data ?? []).map((row): SavedSchedule => ({ id: row.id, name: row.name, mode: row.mode, studyDays: row.study_days, gapMinutes: row.gap_minutes, sections: row.sections, createdAt: row.created_at })) });
  });
  app.post('/api/schedules', async (req, res) => {
    const input = parseOrThrow(scheduleSchema, req.body);
    const { db } = res.locals.context as Context;
    // SQL fetches owned sections, checks clashes and computes metrics. Never trust browser metrics or snapshots.
    const { data, error } = await db.rpc('planner_save_schedule', { p_input: input });
    if (error) fromDatabase(error);
    res.status(201).json({ schedule: data });
  });
  app.patch('/api/schedules/:id', async (req, res) => {
    const scheduleId = id(req);
    const input = parseOrThrow(scheduleNameSchema, req.body);
    const { db, userId } = res.locals.context as Context;
    const { data, error } = await db.from('schedules').update(input).eq('id', scheduleId).eq('user_id', userId).select('id,name').maybeSingle();
    if (error) fromDatabase(error);
    if (!data) throw new AppError('Không tìm thấy lịch.', 404);
    res.json({ schedule: data });
  });
  app.delete('/api/schedules/:id', async (req, res) => {
    const scheduleId = id(req);
    const { db, userId } = res.locals.context as Context;
    const { data, error } = await db.from('schedules').delete().eq('id', scheduleId).eq('user_id', userId).select('id');
    if (error) fromDatabase(error);
    if (!data?.length) throw new AppError('Không tìm thấy lịch.', 404);
    res.status(204).end();
  });
  app.use((_req, res) => res.status(404).json({ message: 'Không tìm thấy API.' }));
  app.use(((error: unknown, _req, res, _next) => {
    const status = error instanceof AppError ? error.status : typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' ? error.status : 500;
    const message = error instanceof AppError ? error.message
      : status === 413 ? 'Nội dung quá lớn. Hãy nhập từng môn rồi thử lại.'
      : status === 415 ? 'Định dạng nội dung không được hỗ trợ.'
      : status === 400 ? 'Nội dung yêu cầu không hợp lệ.'
      : 'Đã có lỗi xảy ra. Vui lòng thử lại.';
    res.status(status).json({ message });
  }) satisfies ErrorRequestHandler);
  return app;
}
