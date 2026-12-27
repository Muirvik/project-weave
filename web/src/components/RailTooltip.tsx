import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

/** One label beside the collapsed rail, for whatever is pointed at or has keyboard focus. */
export const RailTooltip: React.FC<{ container: React.RefObject<HTMLElement | null>; active: boolean }> = ({ container, active }) => {
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);

  useEffect(() => {
    const root = container.current;
    if (!active || !root) return;
    let timer = 0;
    let over: Element | null = null;
    const show = (element: Element) => {
      const text = element.getAttribute('data-tooltip');
      if (!text) return;
      const rect = element.getBoundingClientRect();
      setTip({ text, left: root.getBoundingClientRect().right + 8, top: rect.top + rect.height / 2 });
    };
    const hide = () => {
      window.clearTimeout(timer);
      over = null;
      setTip(null);
    };
    const onOver = (event: MouseEvent) => {
      const element = (event.target as Element).closest('[data-tooltip]');
      if (element === over) return;
      hide();
      over = element;
      if (element) timer = window.setTimeout(() => show(element), 220);
    };
    const onFocus = (event: FocusEvent) => {
      const element = (event.target as Element).closest('[data-tooltip]');
      if (element?.matches(':focus-visible')) show(element);
    };
    root.addEventListener('mouseover', onOver);
    root.addEventListener('mouseleave', hide);
    root.addEventListener('focusin', onFocus);
    root.addEventListener('focusout', hide);
    root.addEventListener('click', hide);
    root.addEventListener('scroll', hide, true);
    return () => {
      hide();
      root.removeEventListener('mouseover', onOver);
      root.removeEventListener('mouseleave', hide);
      root.removeEventListener('focusin', onFocus);
      root.removeEventListener('focusout', hide);
      root.removeEventListener('click', hide);
      root.removeEventListener('scroll', hide, true);
    };
  }, [active, container]);

  if (!active || !tip) return null;
  return createPortal(
    <div className="rail-tooltip" role="presentation" style={{ left: tip.left, top: tip.top }}>{tip.text}</div>,
    document.body
  );
};
