import type { GenderIdentity } from '../types';

interface GenderIconProps {
  gender: GenderIdentity;
  className?: string;
}

export function GenderIcon({ gender, className = 'w-5 h-5' }: GenderIconProps) {
  const isSmall = className.includes('w-3.5');
  const isMedium = className.includes('w-4') || className.includes('w-[18px]');

  const fontSizeClass = isSmall
    ? 'text-[13px]'
    : isMedium
      ? 'text-[16px]'
      : 'text-[18px]';

  // Compensate for Noto Color Emoji bottom padding on Android so the emoji centers with text
  const opticalNudge = gender === 'female' ? '-translate-y-[1.5px]' : '-translate-y-[1px]';

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 leading-none select-none ${fontSizeClass} ${opticalNudge} ${className}`}
      aria-hidden="true"
    >
      {gender === 'female' ? '🐔' : '🦊'}
    </span>
  );
}
