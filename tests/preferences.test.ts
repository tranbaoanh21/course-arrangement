import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { DEFAULT_PREFERENCES, PREFERENCES_KEY, parsePreferences } from '../apps/web/src/lib/preferences.js';
import { translate } from '../apps/web/src/lib/i18n.js';
import { english } from '../apps/web/src/content/english.js';
import { formatMeeting } from '../apps/web/src/utils/schedule.js';

test('preferences default to light and Vietnamese, rejecting invalid saved values', () => {
  assert.deepEqual(DEFAULT_PREFERENCES, { theme: 'light', locale: 'vi' });
  for (const value of [null, '', '{bad', 'null', '42', '{"theme":"system","locale":"fr"}']) assert.deepEqual(parsePreferences(value), DEFAULT_PREFERENCES);
  assert.deepEqual(parsePreferences('{"theme":"dark","locale":"en"}'), { theme: 'dark', locale: 'en' });
});
test('pre-paint script uses explicit defaults and respects saved choices even with storage failures', () => {
  const source = readFileSync(new URL('../apps/web/public/preferences-init.js', import.meta.url), 'utf8');
  for (const [saved, blocked] of [[null, false], [JSON.stringify({ theme: 'dark', locale: 'en' }), false], [null, true]] as const) {
    const root = { lang: '', style: { colorScheme: '' }, classList: { toggle: (_name: string, enabled: boolean) => { dark = enabled; } } };
    let dark = false;
    vm.runInNewContext(source, { document: { documentElement: root }, localStorage: { getItem: (key: string) => { assert.equal(key, PREFERENCES_KEY); if (blocked) throw new Error('blocked'); return saved; } } });
    assert.equal(dark, Boolean(saved));
    assert.equal(root.lang, saved ? 'en' : 'vi');
    assert.equal(root.style.colorScheme, saved ? 'dark' : 'light');
  }
});
test('translations interpolate without changing arbitrary course or user text', () => {
  assert.equal(translate('en', 'Phương án {0}', [2]), 'Option 2');
  assert.equal(translate('vi', 'Phương án {0}', [2]), 'Phương án 2');
  assert.equal(translate('en', 'CO2013 · L01 trùng giờ với CO3093 · L02.'), 'CO2013 · L01 clashes with CO3093 · L02.');
  assert.equal(translate('en', 'Trần Nhật Bảo Anh'), 'Trần Nhật Bảo Anh');
  assert.equal(translate('en', 'CO2013'), 'CO2013');
});
test('meeting labels use the UI language without changing day or time data', () => {
  const meeting = { dayOfWeek: 2, startTime: '07:00', endTime: '08:50' };
  assert.equal(formatMeeting(meeting), 'Thứ 2 · Tiết 2–3 · 07:00–08:50');
  assert.equal(formatMeeting(meeting, 'en'), 'Monday · Period 2–3 · 07:00–08:50');
});
test('all explicit UI translation keys and guide copy have English entries', () => {
  const root = new URL('../apps/web/src/', import.meta.url);
  const files = ['App.tsx', ...['pages', 'components'].flatMap(dir => readdirSync(new URL(`${dir}/`, root)).filter(name => name.endsWith('.tsx')).map(name => `${dir}/${name}`))];
  const missing = new Set<string>();
  const check = (value: string) => { const key = value.trim().replace(/\s+/g, ' '); if (key && !english[key]) missing.add(key); };
  for (const file of files) {
    const ast = ts.createSourceFile(file, readFileSync(new URL(file, root), 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const walk = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(ast) === 't' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) check(node.arguments[0].text);
      ts.forEachChild(node, walk);
    };
    walk(ast);
  }
  for (const file of ['content/documentation.ts', 'content/userGuide.ts']) {
    const ast = ts.createSourceFile(file, readFileSync(new URL(file, root), 'utf8'), ts.ScriptTarget.Latest, true);
    const walk = (node: ts.Node) => { if (ts.isStringLiteral(node) && /[\u00c0-\u024f\u1e00-\u1eff]/.test(node.text)) check(node.text); ts.forEachChild(node, walk); };
    walk(ast);
  }
  assert.deepEqual([...missing], []);
});
