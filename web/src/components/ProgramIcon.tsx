import React from 'react';
import { useWeave } from '../state/store';

/** The registry's mark of a brain in the colour of the text, or its first letter while there is none. */
export const ProgramIcon: React.FC<{ program: string; size?: number }> = ({ program, size = 18 }) => {
  const { programs } = useWeave();
  const known = programs.find((entry) => entry.name === program);
  const svg = known?.icon_svg;
  const style = { width: size, height: size, fontSize: Math.round(size * 0.68) };
  if (!svg) {
    return (
      <span className="program-icon is-letter" style={style} aria-hidden="true">
        {(known?.title || program || '?').charAt(0).toUpperCase()}
      </span>
    );
  }
  // As a mask the drawing is only a picture: nothing in it can run or load.
  const drawing = /xmlns=/.test(svg) ? svg : svg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  const mask = `url("data:image/svg+xml,${encodeURIComponent(drawing).replace(/'/g, '%27')}") center / contain no-repeat`;
  return <span className="program-icon" style={{ ...style, WebkitMask: mask, mask }} aria-hidden="true" />;
};
