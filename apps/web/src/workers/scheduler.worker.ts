import { applyLockedSections, generateCompactSchedules } from '@planner/shared/scheduler';
import { errorMessage, type Course } from '@planner/shared/types';
const scope = self as unknown as { onmessage: ((event: MessageEvent<{ courses: Course[]; lockedSectionIds: number[] }>) => void) | null; postMessage: (value: unknown) => void };
scope.onmessage = ({ data }) => {
  try { scope.postMessage({ result: generateCompactSchedules(applyLockedSections(data.courses, data.lockedSectionIds)) }); }
  catch (error) { scope.postMessage({ error: errorMessage(error) }); }
};
