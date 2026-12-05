import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { COURSE_COLORS } from '../apps/web/src/utils/schedule.js';

const css = readFileSync(new URL('../apps/web/src/index.css', import.meta.url), 'utf8');
function token(name: string, source = css) {
  const match = source.match(new RegExp(`--${name}:\\s*(\\d+)\\s+(\\d+)\\s+(\\d+)\\s*;`));
  assert.ok(match, `Missing RGB token: ${name}`);
  return match.slice(1).map(Number);
}
function luminance(rgb: number[]) {
  const linear = rgb.map(n => { const c = n / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
}
function contrast(a: number[], b: number[]) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
test('light theme preserves HCMUT blue with readable white button text', () => {
  assert.deepEqual(token('brand-primary'), [7, 86, 207]);
  assert.ok(contrast(token('brand-primary'), [255, 255, 255]) >= 4.5);
});
test('main text remains readable on paper and white panels', () => {
  assert.ok(contrast(token('ink'), token('paper')) >= 7);
  assert.ok(contrast(token('ink'), [255, 255, 255]) >= 7);
});
test('all timetable course colors retain readable white labels', () => {
  for (const { bg } of COURSE_COLORS) {
    const rgb = [1, 3, 5].map(i => Number.parseInt(bg.slice(i, i + 2), 16));
    assert.ok(contrast(rgb, [255, 255, 255]) >= 4.5, `${bg} needs more contrast`);
  }
});
test('dark surfaces have readable text, links and visible field boundaries', () => {
  const dark = css.match(/:root\.dark\s*\{([^}]+)\}/)?.[1];
  assert.ok(dark);
  for (const surface of ['paper', 'surface']) {
    assert.ok(contrast(token('ink', dark), token(surface, dark)) >= 7);
    assert.ok(contrast(token('brand-fg', dark), token(surface, dark)) >= 4.5);
    assert.ok(contrast(token('neutral-500', dark), token(surface, dark)) >= 4.5);
    assert.ok(contrast(token('neutral-300', dark), token(surface, dark)) >= 3);
    assert.ok(contrast(token('brand-line', dark), token(surface, dark)) >= 3);
  }
});
