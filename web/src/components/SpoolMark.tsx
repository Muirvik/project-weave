import React from 'react';
import { Check } from 'lucide-react';

/** The logo as a mask, so a drawing from elsewhere can only ever be a shape in the ink of the page. */
export const maskOf = (svg: string): React.CSSProperties => {
  const url = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  return { maskImage: url, WebkitMaskImage: url };
};

/** An app's mark: an outline, filled once it is connected. Without a drawing, its first letter. */
export const SpoolMark: React.FC<{ entry: { name: string; icon_svg?: string }; on?: boolean; tone?: string; small?: boolean }> = ({ entry, on, tone, small }) => (
  <span className={`spool-mark ${on ? 'on' : ''} ${small ? 'small' : ''}`} aria-hidden="true">
    {entry.icon_svg ? <span className="spool-shape" style={maskOf(entry.icon_svg)} /> : <span className="spool-letter">{(entry.name.trim()[0] || '?').toUpperCase()}</span>}
    {on && tone && <span className={`spool-badge ${tone}`}>{tone === 'ok' && <Check size={9} strokeWidth={3.5} />}</span>}
  </span>
);
