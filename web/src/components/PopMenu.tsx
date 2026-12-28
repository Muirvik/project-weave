import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const WIDTH = 220;
const ROW = 36;

export interface MenuItem {
  id: string;
  label: string;
  icon: React.ReactNode;
  badge?: number;
  danger?: boolean;
  onSelect: () => void;
}

export interface MenuSpot {
  left: number;
  top: number;
}

/** Below a button, with their right sides level. */
export const spotBelow = (button: Element): MenuSpot => {
  const box = button.getBoundingClientRect();
  return { left: box.right - WIDTH, top: box.bottom + 4 };
};

/** One short menu for the whole app: arrow keys walk it, Escape or a click beside it closes it. */
export const PopMenu: React.FC<{
  id?: string;
  label: string;
  at: MenuSpot;
  items: MenuItem[];
  onClose: () => void;
  children?: React.ReactNode;
}> = ({ id, label, at, items, onClose, children }) => {
  const box = useRef<HTMLDivElement | null>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const rows = () => [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') || [])];
    rows()[0]?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        close.current();
        if (before?.isConnected) before.focus();
      }
      if (e.key === 'Tab') close.current();
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      const all = rows();
      if (!all.length) return;
      e.preventDefault();
      const now = all.indexOf(document.activeElement as HTMLElement);
      all[(now + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node | null)) close.current();
    };
    const gone = () => close.current();
    // First in line, so Escape closes this menu and not also the drawer under it.
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', gone);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', gone);
    };
  }, []);

  const height = items.length * ROW + (children ? 44 : 0) + 14;
  const style = {
    left: Math.max(12, Math.min(at.left, window.innerWidth - WIDTH - 12)),
    top: Math.max(12, Math.min(at.top, window.innerHeight - height - 12)),
  };
  return createPortal(
    <div ref={box} id={id} className="floating-popover more-popover open" role="menu" aria-label={label} style={style}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          className={`nav-item ${item.danger ? 'danger' : ''}`}
          onClick={() => {
            onClose();
            item.onSelect();
          }}
        >
          {item.icon}
          <span className="nav-item-label">{item.label}</span>
          {item.badge ? <span className="badge badge-accent tabular">{item.badge}</span> : null}
        </button>
      ))}
      {children}
    </div>,
    document.body
  );
};
