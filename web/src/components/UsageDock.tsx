import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Code2, Cpu, KeyRound, Sparkles, Terminal, X, Zap } from 'lucide-react';
import { formatTime } from '../lib/format';
import { t } from '../i18n';
import { useWeave } from '../state/store';
import {
  accountName,
  brainSignedOut,
  currentAccount,
  providerColor,
  providerSignedOut,
  providerUnknown,
  remainingPercent,
  reportsUsage,
  usageLine,
  usageWindows,
  windowName,
} from '../lib/pool';
import type { AcpProgram } from '../types/protocol';

const ProviderGlyph: React.FC<{ program: string; size?: number }> = ({ program, size = 12 }) => {
  if (/claude/i.test(program)) return <Terminal size={size} />;
  if (/codex|openai/i.test(program)) return <Code2 size={size} />;
  if (/antigravity|gemini/i.test(program)) return <Sparkles size={size} />;
  if (/copilot|github/i.test(program)) return <Zap size={size} />;
  if (/qwen/i.test(program)) return <KeyRound size={size} />;
  return <Cpu size={size} />;
};

function arc(radius: number, remaining: number, color: string, width: number): React.ReactNode {
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - remaining / 100);
  return (
    <circle
      cx="18"
      cy="18"
      r={radius}
      fill="none"
      stroke={color}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={circumference}
      strokeDashoffset={offset}
      className="usage-ring-arc"
    />
  );
}

const UsageRing: React.FC<{
  program: AcpProgram;
  usage?: AcpProgram['usage'];
  now: number;
  open: boolean;
  onEnter: (rect: DOMRect) => void;
  onLeave: () => void;
  onToggle: (rect: DOMRect) => void;
}> = ({ program, usage, now, open, onEnter, onLeave, onToggle }) => {
  const account = currentAccount(usage);
  const windows = usageWindows(account?.usage, now);
  const known = windows.filter((window) => remainingPercent(window, now) !== null);
  const ordered = [...known].sort((a, b) => (b.minutes || 0) - (a.minutes || 0));
  const outer = ordered[0] || windows[0];
  const inner = ordered.length > 1 ? ordered[1] : undefined;
  const signedOut = providerSignedOut(usage, program.login?.state);
  const unknown = !signedOut && providerUnknown(usage, now);
  const outerLeft = outer ? remainingPercent(outer, now) : null;
  const innerLeft = inner ? remainingPercent(inner, now) : null;
  // The window that runs out first is the one that counts.
  const least = Math.min(outerLeft ?? 100, innerLeft ?? 100);
  const color = providerColor(program.name);
  const label = signedOut
    ? t('Signed out')
    : unknown
      ? t('Unknown')
      : outerLeft === null
        ? t('Unknown')
        : t('{pct}% left', { pct: least });

  return (
      <button
        type="button"
        className={`usage-ring-btn ${outerLeft !== null && !signedOut && !unknown ? 'is-known' : ''}`}
        data-usage-ring={program.name}
        aria-label={`${program.title || program.name}: ${label}`}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={(event) => onToggle(event.currentTarget.getBoundingClientRect())}
        onMouseEnter={(event) => onEnter(event.currentTarget.getBoundingClientRect())}
        onMouseLeave={onLeave}
      >
        <svg className="usage-ring-svg" viewBox="0 0 36 36" aria-hidden="true" style={signedOut ? { opacity: 0.55 } : undefined}>
          {unknown || signedOut ? (
            <circle cx="18" cy="18" r="15.2" className="usage-ring-dashed" strokeWidth="1.7" />
          ) : (
            <>
              <circle cx="18" cy="18" r="15.2" className="usage-ring-track" strokeWidth={inner ? 2.3 : 2.5} />
              {outerLeft !== null && outerLeft > 0 && arc(15.2, outerLeft, outerLeft <= 25 ? 'var(--warn)' : color, inner ? 2.3 : 2.5)}
              {inner && (
                <>
                  <circle cx="18" cy="18" r="10.9" className="usage-ring-track" strokeWidth="2.3" />
                  {innerLeft !== null && innerLeft > 0 && arc(10.9, innerLeft, innerLeft <= 25 ? 'var(--warn)' : color, 2.3)}
                </>
              )}
            </>
          )}
          <g transform="translate(12 12)" style={{ color: unknown || signedOut ? 'var(--ink-3)' : color }}>
            <ProviderGlyph program={program.name} />
          </g>
        </svg>
        {!unknown && !signedOut && (outerLeft === 0 || innerLeft === 0 || (outerLeft !== null && outerLeft <= 25) || (innerLeft !== null && innerLeft <= 25)) && (
          <span
            className={`usage-ring-dot ${outerLeft === 0 || innerLeft === 0 ? 'bad' : 'warn'}`}
            aria-hidden="true"
          />
        )}
        {signedOut && <span className="usage-ring-dot out" aria-hidden="true" />}
        {outerLeft !== null && !signedOut && !unknown && (
          <span className="usage-ring-text tabular" aria-hidden="true">
            <strong>{program.title || program.name}</strong>
            <span className={least <= 25 ? 'low' : ''}>
              {t('{pct}% left', { pct: least })}
            </span>
          </span>
        )}
      </button>
  );
};

/** Beside the sidebar and level with its ring, always inside the window. On a phone the stylesheet makes it a sheet. */
function popoverStyle(ring: DOMRect): React.CSSProperties | undefined {
  if (window.innerWidth <= 900) return undefined;
  const side = document.querySelector('.sidebar')?.getBoundingClientRect().right || ring.right;
  return {
    left: Math.max(12, Math.min(side + 10, window.innerWidth - 296)),
    bottom: Math.max(12, window.innerHeight - ring.bottom),
    maxHeight: Math.max(200, Math.min(520, ring.bottom - 12)),
  };
}

const UsagePopover: React.FC<{
  program: AcpProgram;
  usage?: AcpProgram['usage'];
  now: number;
  ring: DOMRect;
  onEnter: () => void;
  onLeave: () => void;
  onClose: () => void;
  onManage: () => void;
}> = ({ program, usage, now, ring, onEnter, onLeave, onClose, onManage }) => {
  const accounts = usage?.accounts || [];
  const current = currentAccount(usage);
  const windows = usageWindows(current?.usage, now);
  const signedOut = providerSignedOut(usage, program.login?.state);
  const measured = current?.usage?.measuredAt;
  return createPortal(
    <div
      id="usagePopover"
      className="floating-popover usage-popover open"
      role="dialog"
      aria-label={`${t('Remaining usage')}: ${program.title || program.name}`}
      style={popoverStyle(ring)}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
    >
      <div className="usage-pop-head">
        <span className="usage-pop-title">{program.title || program.name}</span>
        <button type="button" className="btn-icon" onClick={onClose} aria-label={t('Close dialog')}>
          <X size={14} />
        </button>
      </div>
      {signedOut ? (
        <p className="field-hint">{t('Not signed in to this provider yet.')}</p>
      ) : !windows.length ? (
        <p className="field-hint">
          {reportsUsage(program.name)
            ? t('Not measured yet. The numbers appear after the next answer from this brain.')
            : t('This provider does not report usage limits. Weave never invents a percentage.')}
        </p>
      ) : (
        <div className="usage-meter-list">
          {accounts.length > 1 && <span className="field-hint">{accountName(current)}</span>}
          {windows.map((window) => {
            const left = remainingPercent(window, now);
            return (
              <div className="usage-meter-row" key={window.id}>
                <div className="usage-meter-top">
                  <span>{windowName(window)}</span>
                  <strong className="tabular">{left === null ? t('Unknown') : t('{pct}% left', { pct: left })}</strong>
                </div>
                {left !== null && (
                  <div className="usage-bar-track">
                    <div className="usage-bar-fill" style={{ width: `${left}%`, background: left <= 25 ? 'var(--warn)' : providerColor(program.name) }} />
                  </div>
                )}
                {window.resets && window.resets > now ? (
                  <span className="field-hint">{t('Reset {when}', { when: formatTime(window.resets) })}</span>
                ) : left === null ? (
                  <span className="field-hint">{t('This limit has reset. The new number comes with the next answer.')}</span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      {accounts.length > 1 && (
        <div className="usage-accounts-mini">
          {accounts.map((account) => (
            <div className="usage-acc-row" key={account.profile}>
              <span className="usage-acc-name">
                <span className={`usage-acc-dot ${account.state === 'over' ? 'wait' : account.profile === usage?.current ? 'active' : ''}`} />
                <span>{accountName(account) || t('One account')}</span>
              </span>
              <span className="tabular">{usageLine(account, now)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="usage-pop-foot">
        <span className="tabular">{measured && windows.length ? t('Checked at {time}', { time: formatTime(measured) }) : ''}</span>
        <button type="button" className="btn btn-sm" onClick={onManage}>
          {signedOut ? t('Sign in') : t('Manage in Brains')}
        </button>
      </div>
    </div>,
    document.body
  );
};

interface OpenRing {
  name: string;
  ring: DOMRect;
  /** Clicked open: it stays until it is closed on purpose. */
  pinned: boolean;
}

export const UsageDock: React.FC<{ programs: AcpProgram[]; onManage: () => void }> = ({ programs, onManage }) => {
  const { refreshBrains } = useWeave();
  const [open, setOpen] = useState<OpenRing | null>(null);
  const [now, setNow] = useState(Date.now());
  const timer = useRef(0);
  const after = (ms: number, run: () => void) => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(run, ms);
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const clock = window.setInterval(() => setNow(Date.now()), 30_000);
    // The numbers also change through work outside this window.
    const refresh = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshBrains().catch(() => undefined);
    }, 180_000);
    return () => {
      window.clearInterval(clock);
      window.clearInterval(refresh);
    };
  }, [refreshBrains]);

  const name = open?.name || '';
  useEffect(() => {
    if (!name) return;
    const close = () => {
      window.clearTimeout(timer.current);
      setOpen(null);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      document.querySelector<HTMLElement>(`[data-usage-ring="${name}"]`)?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!(event.target as Element | null)?.closest('#usagePopover, [data-usage-ring]')) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
      window.removeEventListener('resize', close);
    };
  }, [name]);

  // Only brains that can answer: the rest are signed in on the Brains page.
  const shown = programs.filter((program) => (program.usage || program.accountPool || program.login) && !brainSignedOut(program));
  if (!shown.length) return null;
  const opened = shown.find((program) => program.name === name);
  const leave = () => after(180, () => setOpen((old) => (old?.pinned ? old : null)));
  const manage = () => {
    setOpen(null);
    onManage();
  };

  return (
    <div className="usage-dock" role="group" aria-label={t('Remaining usage')}>
      <div className="usage-dock-head">
        <span>{t('Remaining usage')}</span>
        <button type="button" className="btn-icon" onClick={manage} aria-label={t('Manage in Brains')} title={t('Manage in Brains')}>
          <Cpu size={12} />
        </button>
      </div>
      <div className="usage-rings-list">
        {[...shown].sort((a, b) => Number(providerUnknown(a.usage || a.accountPool, now)) - Number(providerUnknown(b.usage || b.accountPool, now))).map((program) => (
          <UsageRing
            key={program.name}
            program={program}
            usage={program.usage || program.accountPool}
            now={now}
            open={name === program.name}
            onEnter={(ring) => {
              // A touch screen also reports a hover, right before the tap.
              if (window.matchMedia?.('(hover: none)').matches) return;
              after(open ? 60 : 240, () => setOpen((old) => (old?.pinned ? old : { name: program.name, ring, pinned: false })));
            }}
            onLeave={leave}
            onToggle={(ring) => {
              window.clearTimeout(timer.current);
              setNow(Date.now());
              setOpen((old) => (old?.name === program.name && old.pinned ? null : { name: program.name, ring, pinned: true }));
            }}
          />
        ))}
      </div>
      {open && opened && (
        <UsagePopover
          program={opened}
          usage={opened.usage || opened.accountPool}
          now={now}
          ring={open.ring}
          onEnter={() => window.clearTimeout(timer.current)}
          onLeave={leave}
          onClose={() => setOpen(null)}
          onManage={manage}
        />
      )}
    </div>
  );
};
