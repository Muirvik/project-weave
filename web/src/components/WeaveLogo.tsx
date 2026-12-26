import React from 'react';

interface WeaveLogoProps {
  size?: number;
}

export const WeaveLogo: React.FC<WeaveLogoProps> = ({ size = 26 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    style={{ flexShrink: 0 }}
  >
    <rect width="64" height="64" rx="14" fill="var(--surface-elevated)" stroke="var(--border-strong)" strokeWidth="2" />
    <path
      d="M15 20C23 20 26 44 34 44C42 44 45 20 50 20"
      stroke="var(--accent)"
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <path
      d="M14 44C20 44 24 20 32 20C40 20 42 44 49 44"
      stroke="var(--ink)"
      strokeWidth="5.2"
      strokeLinecap="round"
      strokeOpacity="0.92"
    />
    <circle cx="32" cy="32" r="3.4" fill="var(--accent)" />
  </svg>
);
