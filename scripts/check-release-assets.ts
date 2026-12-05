import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const unredactedHash = 'b56c94d9b8b425dc0fa7fab1389d922b21f750ee60bf0b0844b22030ac773563';
function isKnownOriginal(png: Uint8Array): boolean {
  return createHash('sha256').update(png).digest('hex') === unredactedHash;
}
export function releaseAssetIssues(png: Uint8Array, allowKnownOriginal = false): string[] {
  if (!allowKnownOriginal && isKnownOriginal(png)) return ['Ảnh 03-dan-vao-planner.png là bản gốc. Thay bằng bản che trực tiếp hoặc chủ đích bật ALLOW_ORIGINAL_GUIDE_IMAGE=1. CSS overlay không bảo vệ ảnh gốc.'];
  return [];
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const png = readFileSync(new URL('../apps/web/src/assets/guide/03-dan-vao-planner.png', import.meta.url));
  const allowKnownOriginal = process.env.ALLOW_ORIGINAL_GUIDE_IMAGE === '1';
  const issues = releaseAssetIssues(png, allowKnownOriginal);
  if (allowKnownOriginal && isKnownOriginal(png)) console.warn('Release opt-in: 03-dan-vao-planner.png sẽ được phục vụ nguyên file; lớp che CSS chỉ có tác dụng hiển thị.');
  issues.forEach(issue => console.error(`- ${issue}`));
  process.exitCode = issues.length ? 1 : 0;
}
