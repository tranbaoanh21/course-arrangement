import type { Course, SectionCapacity } from './types.js';

export type CapacityFilter = 'exclude-full' | 'include-full';

export function hasSectionCapacity(section: SectionCapacity): section is SectionCapacity & { registeredCount: number; capacity: number } {
  return typeof section.registeredCount === 'number' && typeof section.capacity === 'number' && section.capacity > 0;
}

// Already registered and unknown-capacity sections remain eligible in both modes.
export function isFullChoice(section: SectionCapacity) {
  return !section.alreadyRegistered && hasSectionCapacity(section) && section.registeredCount >= section.capacity;
}

export function coursesForCapacity(courses: Course[], filter: CapacityFilter) {
  // Empty courses must stay in the input so scheduling never silently drops a course.
  return filter === 'include-full' ? courses : courses.map(course => ({ ...course, sections: course.sections.filter(section => !isFullChoice(section)) }));
}
