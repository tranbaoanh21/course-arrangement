import { english } from '../content/english.js';
import type { Locale } from './preferences.js';

const normalize = (value: string) => value.trim().replace(/\s+/g, ' ');
export function translate(locale: Locale, source: string, values: readonly unknown[] = []): string {
  const key = normalize(source);
  let output = locale === 'en' ? english[key] || source : source;
  // Messages from the API/parser may already contain interpolated values.
  if (locale === 'en' && !english[key] && !values.length) {
    for (const [pattern, replacement] of Object.entries(english)) {
      if (!/\{\d+\}/.test(pattern)) continue;
      const escaped = pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d+\\\}/g, '(.+?)');
      const match = key.match(new RegExp(`^${escaped}$`));
      if (match) return replacement.replace(/\{(\d+)\}/g, (_, index: string) => match[Number(index) + 1] || '');
    }
  }
  output = output.replace(/\{(\d+)\}/g, (token, index: string) => Number(index) < values.length ? String(values[Number(index)] ?? '') : token);
  return output;
}
