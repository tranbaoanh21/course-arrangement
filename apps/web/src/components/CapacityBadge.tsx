import { hasSectionCapacity, isFullChoice } from '@planner/shared/availability';
import type { SectionCapacity } from '@planner/shared/types';
import { usePreferences } from '../lib/PreferencesProvider.js';

export default function CapacityBadge({ section }: { section: SectionCapacity }) {
  const { t } = usePreferences();
  const full = isFullChoice(section);
  return <span className="inline-flex flex-wrap items-center gap-1 text-[11px] font-medium leading-4">
    {hasSectionCapacity(section)
      ? <span className={full ? 'tabular-nums text-amber-800' : 'tabular-nums text-slate-600'}>{section.registeredCount}/{section.capacity}</span>
      : <span className="text-slate-500">{t("Chưa có sĩ số")}</span>}
    {full && <span className="rounded bg-amber-100 px-1.5 text-amber-800">{t("Đầy lúc nhập")}</span>}
  </span>;
}
