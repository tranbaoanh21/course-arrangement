import { usePreferences } from '../lib/PreferencesProvider.js';
import { useEffect } from 'react';
import { AlertCircle, Check, X } from 'lucide-react';

// Phản hồi tạm thời, luôn nằm trong tầm nhìn (không phụ thuộc vị trí cuộn của trang).
export default function Toast({ message, onClose }: { message: string; onClose: () => void }) {
  const { t } = usePreferences();
  const success = message.startsWith('Đã lưu') || message.startsWith('Schedule saved');

  useEffect(() => {
    const timer = setTimeout(onClose, success ? 4500 : 8000);
    return () => clearTimeout(timer);
  }, [message]);

  return (
    <div role="status" className="toast">
      {success ? <Check size={17} className="mt-0.5 shrink-0 text-emerald-300" aria-hidden="true" /> : <AlertCircle size={17} className="mt-0.5 shrink-0 text-amber-300" aria-hidden="true" />}
      <p className="min-w-0 flex-1 text-sm leading-5">{t(message)}</p>
      <button className="toast-close" onClick={onClose} aria-label={t("Đóng thông báo")}><X size={16} /></button>
    </div>
  );
}
