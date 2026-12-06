import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { overviewSections, plannerFeatures, plannerLimits } from '../apps/web/src/content/documentation.js';
import { guideImageFrames } from '../apps/web/src/content/guideImageFrames.js';
import { english } from '../apps/web/src/content/english.js';

test('documentation introduces purpose and features before scope and usage', () => {
  assert.deepEqual(overviewSections.map(section => section.id), ['muc-dich', 'tinh-nang', 'pham-vi']);
  assert.equal(new Set(overviewSections.map(section => section.id)).size, overviewSections.length);
  assert.equal(plannerFeatures.length, 6);
  assert.equal(new Set(plannerFeatures.map(feature => feature.title)).size, plannerFeatures.length);
  assert.ok(plannerFeatures.every(feature => feature.title && feature.description));
});

test('documentation explains registration, live capacity and search limitations', () => {
  const limits = plannerLimits.join(' ');
  assert.match(limits, /HCMUT Planner không phải Web đăng kí môn chính thức/);
  assert.match(limits, /không cập nhật theo thời gian thực/);
  assert.match(limits, /chưa xét tuần học riêng/);
  assert.match(limits, /dừng trước khi thử hết/);
});
test('documentation describes study days as the only ranking priority', () => {
  const text = plannerFeatures.map(feature => feature.description).join(' ');
  assert.match(text, /số ngày lên trường ít nhất/);
  assert.doesNotMatch(text, /thời gian trống|giờ trống|giờ chờ/);
});
test('UI and guide copy distinguish HCMUT Planner from the official registration website', () => {
  const files = ['App.tsx', 'components/CourseList.tsx', 'components/HcmutImportDialog.tsx', 'components/ScheduleSketch.tsx', 'pages/UserGuide.tsx', 'content/documentation.ts', 'content/userGuide.ts', 'content/english.ts'];
  for (const file of files) {
    const source = readFileSync(new URL(`../apps/web/src/${file}`, import.meta.url), 'utf8');
    assert.doesNotMatch(source, /Nhập từ HCMUT|trang đăng ký HCMUT|Trang đăng ký HCMUT|Sang HCMUT:|Trong Planner:|Quay lại Planner:|Mở sẵn Planner|Dán vào Planner|Sao chép từ HCMUT|hệ thống của trường|hệ thống HCMUT|chính thức chính thức/, file);
  }
  assert.equal(english['Web đăng kí môn chính thức'], 'Official course registration website');
  assert.equal(english['Nhập môn'], 'Import courses');
  assert.match(plannerLimits[0], /HCMUT Planner không phải Web đăng kí môn chính thức/);
});
test('all documentation screenshots have a unique, valid PNG source', () => {
  const directory = new URL('../apps/web/src/assets/guide/', import.meta.url);
  const files = readdirSync(directory);
  for (const key of ['01-dang-nhap', 'mybk-dang-ky-mon', 'mybk-dot-dang-ky', 'mybk-dang-ky-hieu-chinh', '03-them-mon', '03-dan-vao-planner', '04-xep-lich', '05-tu-chon', '06-luu-lich']) {
    assert.deepEqual(files.filter(name => name.startsWith(`${key}.`)), [`${key}.png`]);
    const png = readFileSync(new URL(`${key}.png`, directory));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(20) > 0);
  }
});
test('the MyBK registration round screenshot has its header removed from the bitmap', () => {
  const png = readFileSync(new URL('../apps/web/src/assets/guide/mybk-dot-dang-ky.png', import.meta.url));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [3434, 1426]);
  assert.equal(guideImageFrames['mybk-dot-dang-ky'], undefined);
});
test('guide crops match their source images and do not depend on a UI mask for the student number', () => {
  for (const [key, frame] of Object.entries(guideImageFrames)) {
    const png = readFileSync(new URL(`../apps/web/src/assets/guide/${key}.png`, import.meta.url));
    assert.equal(png.readUInt32BE(16), frame.sourceWidth);
    assert.equal(png.readUInt32BE(20), frame.sourceHeight);
    assert.ok(frame.x >= 0 && frame.y >= 0 && frame.width > 0 && frame.height > 0);
    assert.ok(frame.x + frame.width <= frame.sourceWidth && frame.y + frame.height <= frame.sourceHeight);
    if (frame.redaction) {
      assert.ok(frame.redaction.x >= 0 && frame.redaction.y >= 0);
      assert.ok(frame.redaction.x + frame.redaction.width <= frame.width);
      assert.ok(frame.redaction.y + frame.redaction.height <= frame.height);
    }
  }
  const first = guideImageFrames['03-them-mon'];
  assert.deepEqual([first.x, first.y, first.width, first.height], [0, 0, first.sourceWidth, first.sourceHeight]);
  const second = guideImageFrames['03-dan-vao-planner'];
  assert.deepEqual([second.x, second.y, second.width, second.height], [7, 176, 2034, 1142]);
  assert.equal(second.redaction, undefined);
});

test('guide crops only the demo banner from schedule screenshots', () => {
  for (const key of ['04-xep-lich', '05-tu-chon', '06-luu-lich']) {
    const frame = guideImageFrames[key];
    assert.deepEqual([frame.x, frame.y, frame.width, frame.height, frame.redaction], [0, 41, frame.sourceWidth, frame.sourceHeight - 41, undefined]);
  }
});
