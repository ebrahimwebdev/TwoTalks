interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
}

export function BrandLogo({ size = 'md', animated = false }: BrandLogoProps) {
  const dimensions =
    size === 'sm'
      ? { wrap: 'w-11 h-7', circle: 'w-6 h-6', offset: 'left-4' }
      : size === 'lg'
        ? { wrap: 'w-16 h-10', circle: 'w-9 h-9', offset: 'left-6' }
        : { wrap: 'w-13 h-8', circle: 'w-7 h-7', offset: 'left-5' };

  return (
    <div
      className={`relative shrink-0 flex items-center ${dimensions.wrap} ${animated ? 'animate-logo-search' : ''}`}
      aria-hidden="true"
    >
      <span
        className={`absolute left-0 rounded-full bg-[#16B987] ${dimensions.circle}`}
      />
      <span
        className={`absolute ${dimensions.offset} rounded-full bg-[#FF5B6E] ${dimensions.circle}`}
      />
    </div>
  );
}
