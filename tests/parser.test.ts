import test from 'node:test';
import assert from 'node:assert/strict';
import { isImportableSection, parseHcmutRegistration, MAX_IMPORT_TEXT_LENGTH } from '../apps/web/src/utils/hcmutParser.js';
import { changeFullImportSelection, defaultImportSelection, filterImportSections } from '../apps/web/src/utils/hcmutImportSelection.js';
import { isPrivilegedKey } from '../packages/shared/src/keys.js';
test('oversized pasted text is rejected before normalization and parsing', () => {
  assert.throws(() => parseHcmutRegistration('x'.repeat(MAX_IMPORT_TEXT_LENGTH + 1)), /một môn mỗi lần/);
});
test('mixed supported and unsupported meetings exclude the entire section, not just the missing meeting', () => {
  for (const invalidPeriods of ['1 2', '2 4', '12 13']) {
    const parsed = parseHcmutRegistration(`Chọn môn học đăng ký
CO2013 - Hệ cơ sở dữ liệu
L01_L01\t1/40\tV
Thứ 2\t2 3\tH1-101\t2
Thứ 4\t${invalidPeriods}\tH1-101\t2
L02_L02\t1/40\tV
Thứ 3\t4 5\tH1-101\t2
Phiếu đăng ký`);
    assert.deepEqual(parsed.queriedCourse.sections.map(section => section.code), ['L02_L02']);
    assert.ok(parsed.warnings.some(warning => warning.includes('chưa đọc đủ')));
  }
});
const text = `ĐĂNG KÝ/ HIỆU CHỈNH (HK262_D2)
Chọn môn học đăng ký
CO2013 - Hệ cơ sở dữ liệu
CC01_CC01\t30/40\tTA\tCC01\t\tCC01\t\t80
Thứ 4\t- - - - - - - 8 9 - - -\tB1-208\t1
L01_L01\t40/40\tV\tL01\t\tL01\t\t80
Thứ 2\t- - - - - - - 8 9 - - -\tH6-109\t2
L02_L02\t40/40\tV\tL02\t\tL02\t\t80
Thứ 3\t- 2 3 - - -\tH6-109\t2
Phiếu đăng ký
Danh sách đã đăng ký
1CO2013 - Hệ cơ sở dữ liệu4.0
L01_L01\t40/40\tV\tL01\t\tL01\t\t80
Thứ 2\t- - - - - - - 8 9 - - -\tH6-109\t2
Tổng số tín chỉ đăng ký: 4.0`;
test('TypeScript parser preserves period conversion, campus and language', () => {
  const parsed = parseHcmutRegistration(text);
  assert.equal(parsed.semester, 'HK262');
  assert.equal(parsed.suggestedCampus, 2); assert.equal(parsed.suggestedLanguage, 'V');
  const section = parsed.queriedCourse.sections[0];
  assert.equal(section.language, 'TA'); assert.deepEqual(section.campuses, [1]);
  assert.equal(section.meetings[0].startTime, '13:00'); assert.equal(section.meetings[0].endTime, '14:50');
});
test('full sections excluded by default, but can be explicitly allowed', () => {
  const sections = parseHcmutRegistration(text).queriedCourse.sections;
  assert.equal(isImportableSection(sections[1]), true); assert.equal(isImportableSection(sections[2]), false);
  assert.equal(isImportableSection(sections[2], true), true);
});
test('including full sections selects all matching choices and can be turned off without touching other choices', () => {
  const sections = parseHcmutRegistration(text).queriedCourse.sections;
  const full = sections[2];
  const all = [
    ...sections,
    { ...full, code: 'L03_L03' },
    { ...full, code: 'L04_L04', registeredCount: 30, isFull: false },
    { ...full, code: 'L05_L05', campuses: [1] },
    { ...full, code: 'CC02_CC02', language: 'TA' },
  ];
  const matching = filterImportSections(all, 'V', 2);
  const initial = defaultImportSelection(matching);
  assert.deepEqual(initial, new Set(['L01_L01', 'L04_L04']));
  initial.delete('L04_L04'); // An available section the user explicitly removed.
  const bulk = changeFullImportSelection(matching, initial, true);
  assert.deepEqual(bulk, new Set(['L01_L01', 'L02_L02', 'L03_L03']));
  assert.deepEqual(initial, new Set(['L01_L01']));
  assert.deepEqual(changeFullImportSelection(matching, bulk, false), initial);
  const newCampus = filterImportSections(all, 'V', 1);
  assert.deepEqual(defaultImportSelection(newCampus, true), new Set(['L05_L05']));
  assert.deepEqual(defaultImportSelection(newCampus), new Set());
});
test('rejects private API keys in both new and legacy formats', () => {
  assert.equal(isPrivilegedKey('sb_secret_example'), true);
  assert.equal(isPrivilegedKey(`eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role: 'service_role' }))}.signature`), true);
  assert.equal(isPrivilegedKey('sb_publishable_example'), false);
  assert.equal(isPrivilegedKey(`eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role: 'anon' }))}.signature`), false);
});
