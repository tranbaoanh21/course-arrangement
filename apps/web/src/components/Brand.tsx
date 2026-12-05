const logos = {
  horizontal: { src: '/branding/logo-horizontal.png', width: 1427, height: 397 },
  full: { src: '/branding/logo-full.png', width: 1200, height: 910 },
  icon: { src: '/branding/icon-128.png', width: 128, height: 128 },
};

export default function Brand({ compact = false, variant = 'horizontal', className }: { compact?: boolean; variant?: keyof typeof logos; className?: string }) {
  const logo = logos[compact ? 'icon' : variant] || logos.horizontal;
  const defaultClassName = compact
    ? 'size-10 shrink-0 object-contain'
    : 'h-[52px] w-[185px] max-w-full shrink-0 object-contain';
  return (
    <img
      src={logo.src}
      alt="HCMUT Planner"
      width={logo.width}
      height={logo.height}
      className={`brand-logo ${className || defaultClassName}`}
      decoding="async"
    />
  );
}
