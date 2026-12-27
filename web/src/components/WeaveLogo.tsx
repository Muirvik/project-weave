import React from 'react';

interface WeaveLogoProps {
  size?: number;
}

/** Monochrome woven knot mark aligned with Weave's near-monochrome aesthetic. */
export const WeaveLogo: React.FC<WeaveLogoProps> = ({ size = 24 }) => (
  <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true" className="weave-mark">
    <rect width="64" height="64" rx="15" className="weave-mark-bg" />
    <path
      d="M15 21C23 21 25 43 33 43C41 43 43 21 50 21"
      className="weave-mark-strand-a"
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <path
      d="M14 43C20 43 24 21 32 21C40 21 42 43 49 43"
      className="weave-mark-strand-b"
      strokeWidth="5.2"
      strokeLinecap="round"
    />
    <circle cx="32" cy="32" r="3.4" className="weave-mark-knot" />
  </svg>
);
