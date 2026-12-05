import type { GuideImageFrame } from '../content/guideImageFrames.js';

export default function GuideImage({ src, alt, frame, onError }: { src: string; alt: string; frame?: GuideImageFrame; onError?: () => void }) {
  if (!frame) return <img src={src} alt={alt} loading="lazy" width="1600" height="900" className="block h-auto w-full" onError={onError} />;
  return (
    <div className="relative w-full overflow-hidden" style={{ aspectRatio: `${frame.width} / ${frame.height}` }}>
      <img src={src} alt={alt} loading="lazy" width={frame.sourceWidth} height={frame.sourceHeight} onError={onError}
        className="absolute block h-auto max-w-none"
        style={{ width: `${frame.sourceWidth / frame.width * 100}%`, left: `${-frame.x / frame.width * 100}%`, top: `${-frame.y / frame.height * 100}%` }} />
      {frame.redaction && <span aria-hidden="true" className="pointer-events-none absolute bg-[#111827]"
        style={{ left: `${frame.redaction.x / frame.width * 100}%`, top: `${frame.redaction.y / frame.height * 100}%`, width: `${frame.redaction.width / frame.width * 100}%`, height: `${frame.redaction.height / frame.height * 100}%` }} />}
    </div>
  );
}
