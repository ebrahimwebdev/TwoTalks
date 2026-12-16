import { useId } from 'react';
import type { GenderIdentity } from '../types';

interface GenderIconProps {
  gender: GenderIdentity;
  className?: string;
}

export function GenderIcon({ gender, className = 'w-5 h-5' }: GenderIconProps) {
  const clipId = useId();

  if (gender === 'female') {
    // Classic circular profile silhouette avatar (Female: curved hair silhouette + shoulders)
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId}>
            <circle cx="12" cy="12" r="11" />
          </clipPath>
        </defs>
        <circle cx="12" cy="12" r="11" fill="#E4E6EB" />
        <g clipPath={`url(#${clipId})`}>
          {/* Hair silhouette around head */}
          <path
            d="M12 4.3C8.8 4.3 6.8 6.7 6.8 10.1C6.8 12.1 6.3 13.7 5.7 14.8C6.6 15.3 7.8 15.5 8.8 15.3V13.8C8.1 13.1 7.8 12 7.8 10.7C7.8 8.3 9.5 6.8 12 6.8C14.5 6.8 16.2 8.3 16.2 10.7C16.2 12 15.9 13.1 15.2 13.8V15.3C16.2 15.5 17.4 15.3 18.3 14.8C17.7 13.7 17.2 12.1 17.2 10.1C17.2 6.7 15.2 4.3 12 4.3Z"
            fill="#65686C"
          />
          {/* Face / head */}
          <ellipse cx="12" cy="10.4" rx="3.4" ry="4.1" fill="#65686C" />
          {/* Shoulders */}
          <path
            d="M4.2 22.8C4.6 18.2 7.8 15.9 12 15.9C16.2 15.9 19.4 18.2 19.8 22.8H4.2Z"
            fill="#65686C"
          />
        </g>
        <circle
          cx="12"
          cy="12"
          r="11"
          stroke="#EC4899"
          strokeOpacity="0.55"
          strokeWidth="1.1"
        />
      </svg>
    );
  }

  // Classic circular profile silhouette avatar (Male: clean head + broad shoulders)
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <clipPath id={clipId}>
          <circle cx="12" cy="12" r="11" />
        </clipPath>
      </defs>
      <circle cx="12" cy="12" r="11" fill="#E4E6EB" />
      <g clipPath={`url(#${clipId})`}>
        {/* Head */}
        <ellipse cx="12" cy="9.7" rx="3.7" ry="4.3" fill="#65686C" />
        {/* Broad shoulders */}
        <path
          d="M3.4 23C3.9 17.9 7.5 15.5 12 15.5C16.5 15.5 20.1 17.9 20.6 23H3.4Z"
          fill="#65686C"
        />
      </g>
      <circle
        cx="12"
        cy="12"
        r="11"
        stroke="#0EA5E9"
        strokeOpacity="0.55"
        strokeWidth="1.1"
      />
    </svg>
  );
}
