import { usePreferences } from '../lib/PreferencesProvider.js';
import { useState } from 'react';
import { Image } from 'lucide-react';
import GuideImage from './GuideImage.js';
import { guideImageFrames } from '../content/guideImageFrames.js';

export default function GuideScreenshot({ src, alt, imageKey, caption }: { src?: string | null; alt: string; imageKey?: string; caption?: string }) {
  const { t } = usePreferences();
  const [failed, setFailed] = useState(false);
  const frame = imageKey ? guideImageFrames[imageKey] : undefined;
  const href = frame && imageKey ? `/huong-dan?anh=${encodeURIComponent(imageKey)}` : src;
  return (
    <figure className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-slate-50/70">
      {src && !failed ? (
        <>
          <a href={href || undefined} target="_blank" rel="noopener noreferrer" aria-label={t("Mở ảnh lớn: {0}", [alt])} className="block cursor-zoom-in rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand">
            <GuideImage src={src} alt={alt} frame={frame} onError={() => setFailed(true)} />
          </a>
          <figcaption className="border-t border-slate-200 px-4 py-2.5 text-xs leading-5 text-slate-500">{caption && <span className="mr-2 font-medium text-slate-700">{caption}</span>}{t("Nhấn vào ảnh để xem rõ hơn.")}</figcaption>
        </>
      ) : (
        <div className="flex min-h-24 flex-col items-center justify-center gap-1 px-5 py-5 text-center" role="img" aria-label={t("Vị trí ảnh hướng dẫn: {0}", [alt])}>
          <Image size={18} strokeWidth={1.5} className="text-slate-400" aria-hidden="true" />
          <span className="text-xs text-slate-500">{t("Ảnh minh họa sẽ được bổ sung")}</span>
        </div>
      )}
    </figure>
  );
}
