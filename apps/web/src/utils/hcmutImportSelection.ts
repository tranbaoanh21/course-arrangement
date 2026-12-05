import { isImportableSection, type ParsedSection } from './hcmutParser.js';

export function filterImportSections(sections: readonly ParsedSection[], language: string, campus: string | number) {
  return sections.filter(section =>
    (!language || section.language === language) && (!campus || section.campuses.includes(Number(campus))),
  );
}

export function defaultImportSelection(sections: readonly ParsedSection[], allowFull = false) {
  return new Set(sections.filter(section => isImportableSection(section, allowFull)).map(section => section.code));
}

export function changeFullImportSelection(sections: readonly ParsedSection[], selectedCodes: ReadonlySet<string>, allowFull: boolean) {
  const next = new Set(selectedCodes);
  for (const section of sections) {
    if (isImportableSection(section)) continue;
    if (allowFull) next.add(section.code);
    else next.delete(section.code);
  }
  return next;
}
