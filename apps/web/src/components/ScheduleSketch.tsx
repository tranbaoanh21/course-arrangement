import { ArrowUpRight } from 'lucide-react';
import { usePreferences } from '../lib/PreferencesProvider.js';
import { COURSE_COLORS } from '../utils/schedule.js';

// Minh họa tĩnh cho màn đăng nhập: năm môn gom vào hai ngày, các ngày còn lại co lại.
const START = 7 * 60;
const SPAN = 11 * 60;
const [GREEN, ORANGE, VIOLET, RASPBERRY, TEAL] = COURSE_COLORS.map((color) => color.bg);

const toMinutes = (time: string) => {
  const [hour, minute] = time.split(':').map(Number);
  return hour * 60 + minute;
};

const COLUMNS: { label: string; blocks?: [string, string, string, string][] }[] = [
  { label: 'T2', blocks: [['CO2013', GREEN, '07:00', '08:50'], ['CO3093', ORANGE, '09:00', '10:50'], ['CO2003', VIOLET, '13:00', '14:50']] },
  { label: 'T3' },
  { label: 'T4', blocks: [['SP1035', RASPBERRY, '07:00', '08:50'], ['SP1007', TEAL, '09:00', '10:50'], ['CO2013', GREEN, '13:00', '14:50'], ['CO3093', ORANGE, '15:00', '16:50']] },
  { label: 'T5' },
  { label: 'T6' },
  { label: 'T7' },
];

const TEMPLATE = '1fr 24px 1fr 20px 20px 20px';

export default function ScheduleSketch({ className = '' }: { className?: string }) {
  const { t } = usePreferences();
  return (
    <figure className={`w-full max-w-[360px] ${className}`}>
      <div aria-hidden="true" className="overflow-hidden rounded-xl border border-blue-100 bg-surface text-left">
        <div className="grid border-b border-slate-200 bg-slate-50" style={{ gridTemplateColumns: TEMPLATE }}>
          {COLUMNS.map((column) => (
            <span key={t(column.label)} className={`py-1.5 text-center text-[10px] font-semibold ${column.blocks ? 'text-ink' : 'text-slate-500'}`}>{t(column.label)}</span>
          ))}
        </div>
        <div className="grid h-[230px]" style={{ gridTemplateColumns: TEMPLATE }}>
          {COLUMNS.map((column) => (
            <div key={t(column.label)} className={`relative border-l border-slate-200 first:border-l-0 ${column.blocks ? '' : 'sketch-hatch'}`}>
              {column.blocks?.map(([code, color, start, end]) => (
                <span
                  key={`${code}-${start}`}
                  className="absolute inset-x-0.5 rounded px-1.5 pt-1 text-[10px] font-bold leading-3 text-white"
                  style={{ background: color, top: `${((toMinutes(start) - START) / SPAN) * 100}%`, height: `${((toMinutes(end) - toMinutes(start)) / SPAN) * 100}%` }}
                >
                  {code}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm leading-6 text-slate-600">
        <p>{t("Ví dụ: từ các lớp trên Web đăng kí môn chính thức, HCMUT Planner xếp năm môn vào Thứ 2 và Thứ 4, ưu tiên tổ hợp ít ngày lên trường nhất.")}</p>
        <a href="https://mybk.hcmut.edu.vn/dkmh/dangKyMonHocForm.action" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex min-h-10 items-center gap-1 rounded text-sm font-medium text-brand-fg underline underline-offset-4 hover:text-brand-strong">
          {t("Web đăng kí môn chính thức")}<ArrowUpRight size={15} className="shrink-0" aria-hidden="true" />
        </a>
      </figcaption>
    </figure>
  );
}
