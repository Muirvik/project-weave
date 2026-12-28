import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useWeave } from '../state/store';
import { THREAD_COLORS, paint, errorText, threadColorCss } from '../lib/format';
import { t } from '../i18n';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  /** True once something was typed: a click beside the dialog then no longer closes it. */
  dirty?: boolean;
  busy?: boolean;
  width?: number;
  alert?: boolean;
}

/** One dialog for the whole app: it keeps the keyboard inside and gives focus back when it closes. */
export const Dialog: React.FC<DialogProps> = ({ title, onClose, children, dirty, busy, width, alert }) => {
  const titleId = useId();
  const boxRef = useRef<HTMLDivElement | null>(null);
  const pressedBackdrop = useRef(false);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const box = boxRef.current;
    if (box && !box.contains(document.activeElement)) {
      const first = box.querySelector<HTMLElement>('[data-autofocus]') ?? box.querySelector<HTMLElement>('input, select, textarea');
      (first ?? box).focus();
    }
    return () => {
      if (previous?.isConnected) previous.focus();
    };
  }, []);

  // A button that turns itself off drops the focus on the page, out of reach of the handler below.
  useEffect(() => {
    const onLostKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || busy || document.activeElement !== document.body) return;
      if (Array.from(document.querySelectorAll('.modal-card')).pop() === boxRef.current) onClose();
    };
    document.addEventListener('keydown', onLostKey);
    return () => document.removeEventListener('keydown', onLostKey);
  }, [busy, onClose]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (!busy) onClose();
      return;
    }
    if (e.key !== 'Tab' || !boxRef.current) return;
    const items = Array.from(boxRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (!items.length) {
      e.preventDefault();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const now = document.activeElement;
    if (e.shiftKey && (now === first || now === boxRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && now === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        pressedBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedBackdrop.current && !dirty && !busy) onClose();
      }}
    >
      <div
        ref={boxRef}
        className="modal-card"
        role={alert ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        style={width ? { maxWidth: width } : undefined}
        onKeyDown={onKeyDown}
      >
        <div className="modal-head">
          <h2 className="modal-title" id={titleId}>
            {title}
          </h2>
          <button type="button" className="btn-icon" onClick={onClose} disabled={busy} aria-label={t('Close dialog')}>
            <X size={16} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

interface ConfirmAsk {
  title: string;
  body: string;
  action: string;
}

/** Asks before something that cannot be undone: `if (await confirm({...})) ...`, with `node` in the page. */
export function useConfirm(): { confirm: (ask: ConfirmAsk) => Promise<boolean>; node: React.ReactNode } {
  const [open, setOpen] = useState<(ConfirmAsk & { done: (yes: boolean) => void }) | null>(null);

  const confirm = useCallback(
    (ask: ConfirmAsk) =>
      new Promise<boolean>((resolve) => {
        setOpen({
          ...ask,
          done: (yes) => {
            setOpen(null);
            resolve(yes);
          },
        });
      }),
    []
  );

  const node = open ? (
    <Dialog title={open.title} onClose={() => open.done(false)} width={420} alert>
      <p style={{ margin: 0 }}>{open.body}</p>
      <div className="modal-foot">
        <button type="button" className="btn" data-autofocus onClick={() => open.done(false)}>
          {t('Cancel')}
        </button>
        <button type="button" className="btn btn-danger-solid" onClick={() => open.done(true)}>
          {open.action}
        </button>
      </div>
    </Dialog>
  ) : null;

  return { confirm, node };
}

interface TabsProps<T extends string> {
  label: string;
  value: T;
  onChange: (value: T) => void;
  tabs: { id: T; label: React.ReactNode }[];
  /** Shared with the matching `TabPanel`. */
  name: string;
  className?: string;
  tabClassName?: string;
}

export function Tabs<T extends string>({
  label,
  value,
  onChange,
  tabs,
  name,
  className = 'tabs-bar',
  tabClassName = 'tab-btn',
}: TabsProps<T>): React.ReactElement {
  const listRef = useRef<HTMLDivElement | null>(null);
  const onKeyDown = (e: React.KeyboardEvent) => {
    const at = tabs.findIndex((tab) => tab.id === value);
    let to = -1;
    if (e.key === 'ArrowRight') to = (at + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') to = (at - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = tabs.length - 1;
    if (to < 0) return;
    e.preventDefault();
    onChange(tabs[to].id);
    listRef.current?.querySelectorAll<HTMLElement>('[role="tab"]')[to]?.focus();
  };

  return (
    <div className={className} role="tablist" aria-label={label} ref={listRef} onKeyDown={onKeyDown}>
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${name}-tab-${tab.id}`}
          aria-controls={`${name}-panel`}
          aria-selected={tab.id === value}
          tabIndex={tab.id === value ? 0 : -1}
          className={`${tabClassName} ${tab.id === value ? 'active' : ''}`}
          onClick={() => onChange(tab.id)}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

export const TabPanel: React.FC<{ name: string; value: string; className?: string; children: React.ReactNode }> = ({
  name,
  value,
  className,
  children,
}) => (
  <div role="tabpanel" id={`${name}-panel`} aria-labelledby={`${name}-tab-${value}`} className={className}>
    {children}
  </div>
);

export interface LoadState {
  loading: boolean;
  error: string;
  reload: () => void;
}

/** Runs a refresh when the page opens, and again after every reconnect. */
export function useLoad(refresh: () => Promise<unknown>, wanted = true): LoadState {
  const { demoMode, wsStatus } = useWeave();
  const ready = wanted && (demoMode || wsStatus === 'connected');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const turn = useRef(0);

  const reload = useCallback(() => {
    turn.current += 1;
    const mine = turn.current;
    setLoading(true);
    setError('');
    refresh()
      .catch((err) => {
        if (mine === turn.current) setError(errorText(err));
      })
      .finally(() => {
        if (mine === turn.current) setLoading(false);
      });
  }, [refresh]);

  useEffect(() => {
    if (!ready) return;
    reload();
    return () => {
      turn.current += 1;
    };
  }, [reload, ready]);

  return { loading, error, reload };
}

/** The line above a list: loading, or why it could not load, with a way to try again. */
export const LoadNote: React.FC<{ load: LoadState; empty: boolean; what: string }> = ({ load, empty, what }) => {
  if (load.error) {
    return (
      <div className="alert-box" role="alert">
        <span>
          {t('Could not load {what}. {error}', { what: t(what), error: load.error })}
        </span>{' '}
        <button type="button" className="btn btn-sm" onClick={load.reload}>
          {t('Try again')}
        </button>
      </div>
    );
  }
  if (load.loading && empty) {
    return (
      <p className="field-hint" role="status">
        {t('Loading {what}...', { what: t(what) })}
      </p>
    );
  }
  return null;
};

export const ColorSwatches: React.FC<{ label: string; avatar?: boolean; value: string; onChange: (color: string) => void }> = ({
  label,
  value,
  onChange, avatar,
}) => {
  const id = useId();
  return (
    <div className="field" role="group" aria-labelledby={id}>
      <span className="field-label" id={id}>
        {label}
      </span>
      <div className="color-swatches">
        {THREAD_COLORS.map((c) => {
          const name = avatar && c === 'plum' ? t('White') : t(c);
          return (
          <button
            key={c}
            type="button"
            className={`color-dot-btn ${value === c ? 'selected' : ''}`}
            style={{ background: avatar ? paint(c) : threadColorCss(c) }}
            aria-label={name}
            aria-pressed={value === c}
            title={name}
            onClick={() => onChange(c)}
          />
        )})}
      </div>
    </div>
  );
};

const HOLD_MS = 1000;

/** For a risky yes: it needs a one-second hold, by pointer or key, so a stray tap does nothing. */
export const HoldButton: React.FC<{ label: string; disabled?: boolean; onHeld: () => void }> = ({
  label,
  disabled,
  onHeld,
}) => {
  const [holding, setHolding] = useState(false);
  const [hint, setHint] = useState(false);
  const timer = useRef(0);
  const byHand = useRef(false);
  const { confirm, node } = useConfirm();

  const stop = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = 0;
    setHolding(false);
  }, []);
  useEffect(() => stop, [stop]);

  const start = () => {
    if (disabled || timer.current) return;
    byHand.current = true;
    setHolding(true);
    setHint(false);
    timer.current = window.setTimeout(() => {
      stop();
      onHeld();
    }, HOLD_MS);
  };
  const release = () => {
    if (timer.current) setHint(true);
    stop();
  };

  return (
    <>
      <button
        type="button"
        className={`btn btn-primary btn-sm btn-hold ${holding ? 'holding' : ''}`}
        disabled={disabled}
        onPointerDown={(e) => {
          if (e.button === 0) start();
        }}
        onPointerUp={release}
        onPointerLeave={stop}
        onPointerCancel={stop}
        onContextMenu={(e) => e.preventDefault()}
        onBlur={stop}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) start();
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            release();
          }
        }}
        onClick={async () => {
          // A screen reader or voice control clicks without a press that could be held.
          if (byHand.current) {
            byHand.current = false;
            return;
          }
          const yes = await confirm({ title: `${label}?`, body: t('This action is marked as risky.'), action: label });
          if (yes) onHeld();
        }}
      >
        <span>{t('Hold to {action}', { action: label.charAt(0).toLowerCase() + label.slice(1) })}</span>
      </button>
      {hint && (
        <span className="field-hint" role="status">
          {t('Keep holding for one second.')}
        </span>
      )}
      {node}
    </>
  );
};
