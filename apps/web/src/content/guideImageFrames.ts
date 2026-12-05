export interface GuideImageFrame {
  sourceWidth: number;
  sourceHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  redaction?: { x: number; y: number; width: number; height: number };
}

function withoutDemoBanner(sourceHeight: number): GuideImageFrame {
  const width = 1280;
  const bannerHeight = 41;
  return { sourceWidth: width, sourceHeight, x: 0, y: bannerHeight, width, height: sourceHeight - bannerHeight };
}

// Coordinates refer to the current screenshot files, without editing the PNGs.
export const guideImageFrames: Record<string, GuideImageFrame> = {
  '03-them-mon': { sourceWidth: 3434, sourceHeight: 1936, x: 0, y: 0, width: 3434, height: 1936 },
  '03-dan-vao-planner': {
    // The student number is already redacted in the source image.
    sourceWidth: 2048, sourceHeight: 1324, x: 7, y: 176, width: 2034, height: 1142,
  },
  '04-xep-lich': withoutDemoBanner(1363),
  '05-tu-chon': withoutDemoBanner(1257),
  '06-luu-lich': withoutDemoBanner(1295),
};
