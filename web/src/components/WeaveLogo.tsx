import React from 'react';

interface WeaveLogoProps {
  size?: number;
}

/** The same mark as `design/logo/weave-mark.svg`. Change both together. */
export const WeaveLogo: React.FC<WeaveLogoProps> = ({ size = 26 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" style={{ flexShrink: 0 }}>
    <rect width="64" height="64" rx="14" fill="#171419" />
    <path
      d="M16 20C24 20 26 44 34 44C42 44 44 20 50 20"
      stroke="#D9944A"
      strokeWidth="5.5"
      strokeLinecap="round"
    />
    <path
      d="M14 44C20 44 24 20 32 20C40 20 42 44 48 44"
      stroke="#EEE6DB"
      strokeWidth="5.5"
      strokeLinecap="round"
      strokeOpacity="0.92"
    />
    <circle cx="32" cy="32" r="3.5" fill="#D9944A" />
  </svg>
);
