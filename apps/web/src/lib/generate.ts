import { AppError, type Course, type GenerationResult } from '@planner/shared/types';
export function generateInWorker(courses: Course[], lockedSectionIds: number[]): Promise<GenerationResult> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/scheduler.worker.ts', import.meta.url), { type: 'module' });
    const finish = () => { clearTimeout(timer); worker.terminate(); };
    const timer = setTimeout(() => { finish(); reject(new AppError('Xếp lịch đang mất nhiều thời gian. Thử bớt lớp hoặc khóa những lớp bạn đã chốt rồi gợi ý lại.')); }, 15_000);
    worker.onmessage = ({ data }: MessageEvent<{ result?: GenerationResult; error?: string }>) => {
      finish();
      if (data.result) resolve(data.result); else reject(new AppError(data.error || 'Không thể xếp lịch.'));
    };
    worker.onerror = () => { finish(); reject(new AppError('Chưa thể xếp lịch. Hãy tải lại trang rồi thử lại.')); };
    worker.postMessage({ courses, lockedSectionIds });
  });
}
