import React, { useEffect, useMemo, useState } from 'react';
import loops from '../assets/loops.json';
import { fetchAuthBlobUrl } from '../lib/api';
import { threadColorCss } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent } from '../types/protocol';
import type { ThreadState } from './ThreadLine';

const LOOP_DATA = loops as Record<string, number[][]>;
export const LOOP_NAMES = Object.keys(LOOP_DATA);

type LoopName = string;
type Segment = number[];

export function fnv1a(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function loopContourPath(name: LoopName): string {
  const segments = (LOOP_DATA[name] || LOOP_DATA.Pip) as Segment[];
  const parts = segments.map((segment) => {
    if (segment[0] === 0) return `M${segment[1]} ${segment[2]}`;
    if (segment[0] === 1) return `L${segment[1]} ${segment[2]}`;
    if (segment[0] === 2) return `Q${segment[1]} ${segment[2]} ${segment[3]} ${segment[4]}`;
    return `C${segment[1]} ${segment[2]} ${segment[3]} ${segment[4]} ${segment[5]} ${segment[6]}`;
  });
  parts.push('M-30 8 C-31 24 -32 34 -16 37 Q0 39 14 35');
  return parts.join(' ');
}

export function resolveLoopName(agent: Pick<Agent, 'id' | 'shape'>): LoopName {
  if (agent.shape && Object.hasOwn(LOOP_DATA, agent.shape)) return agent.shape as LoopName;
  return LOOP_NAMES[fnv1a(agent.id) % LOOP_NAMES.length] || 'Pip';
}

const STRANDS: Record<string, string> = {
  loop: 'M-34 22 C-24-36 10-36 8 6 C6 36-20 34-18 4 C-16-24 22-30 34 18',
  coil: 'M-34 18 C-20-28 24-28 28 2 C32 32-24 38-28 4 C-32-28 22-34 30-4',
  bow: 'M-30 22 C-38-20-4-38 12-12 C28 14 2 38-18 22 C-34 10-12-22 22-18',
  heart: 'M0 30 C-42 4-34-28-12-28 C0-28 0-16 0-16 C0-16 0-28 12-28 C34-28 42 4 0 30',
  star: 'M0-36 L10-10 36-10 16 6 24 34 0 18-24 34-16 6-36-10-10-10Z',
  knot: 'M-28-20 C28-42 38 22 0 24 C-38 26-38-28 0-24 C38-20 28 38-8 30',
  snail: 'M-30 22 C-38-12-4-34 20-20 C44-6 26 30 0 26 C-24 22-20-10 2-12 C24-14 24 12 8 12',
  yarn: 'M-32 20 C-20-34 30-34 30 4 C30 42-28 38-28 2 C-28-30 24-30 26 2',
};

const SAMPLE_PICTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#23293A"/><circle cx="32" cy="25" r="11" fill="#E8C7A8"/><path d="M12 60c2-13 11-20 20-20s18 7 20 20" fill="#5D70B8"/></svg>'
  );

export type AvatarState = 'idle' | 'working' | 'waiting' | 'failed';

export function avatarState(state?: ThreadState | AvatarState): AvatarState {
  if (state === 'waiting' || state === 'failed') return state;
  if (state === 'thinking' || state === 'writing' || state === 'tool') return 'working';
  return 'idle';
}

interface AgentAvatarProps {
  agent: Pick<Agent, 'id' | 'color' | 'shape' | 'drawing' | 'picture'> & { name?: string };
  size?: number;
  state?: ThreadState | AvatarState;
  className?: string;
}

/** The fifteen Loop characters, with stable automatic choice and four live states. */
export const AgentAvatar: React.FC<AgentAvatarProps> = ({ agent, size = 28, state, className = '' }) => {
  const { session, demoMode } = useWeave();
  const [picture, setPicture] = useState('');
  const visualState = avatarState(state);
  const color = threadColorCss(agent.color);
  const hash = fnv1a(agent.id);
  const blinkDelay = `-${((hash % 37) / 10).toFixed(1)}s`;
  const loopName = useMemo(() => resolveLoopName(agent), [agent.id, agent.shape]);
  const wantsPicture = agent.shape === 'picture' && Boolean(agent.picture);

  useEffect(() => {
    let gone = false;
    let made = '';
    setPicture('');
    if (!wantsPicture || !agent.picture) return;
    if (agent.picture.startsWith('data:')) {
      setPicture(agent.picture);
      return;
    }
    if (demoMode) {
      setPicture(SAMPLE_PICTURE);
      return;
    }
    const baseUrl = session?.baseUrl;
    const token = session?.token;
    if (baseUrl === undefined || !token) return;
    fetchAuthBlobUrl(baseUrl, token, agent.picture, true)
      .then((url) => {
        if (gone) {
          URL.revokeObjectURL(url);
          return;
        }
        made = url;
        setPicture(url);
      })
      .catch(() => {
        if (!gone) setPicture('');
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [wantsPicture, agent.picture, demoMode, session?.baseUrl, session?.token]);

  const style = {
    '--av-size': `${size}px`,
    '--c': color,
    '--blink-delay': blinkDelay,
  } as React.CSSProperties;
  const strokeWidth = size <= 28 ? 8.2 : 6.8;
  const stateDot = <span className="av-state-dot" aria-hidden="true" />;

  if (wantsPicture && picture) {
    return (
      <span className={`agent-avatar is-picture ${className}`} data-state={visualState} data-loop={loopName} style={style}>
        <span className="av-picture-ring">
          <img className="av-picture-img" src={picture} alt="" />
        </span>
        {stateDot}
      </span>
    );
  }

  const drawn = agent.shape === 'drawn';
  const strand = agent.shape ? STRANDS[agent.shape] : '';
  const drawingPath = drawn && agent.drawing?.length
    ? agent.drawing.map((point, index) => `${index === 0 ? 'M' : 'L'}${point[0] * 48} ${point[1] * 48}`).join(' ')
    : drawn
      ? 'M-34 22 C-24-36 10-36 8 6 C6 36-20 34-18 4 C-16-24 22-30 34 18'
      : strand;

  return (
    <span
      className={`agent-avatar ${className}`}
      data-state={visualState}
      data-loop={drawn || strand ? agent.shape : loopName}
      style={style}
    >
      <svg viewBox="-58 -58 116 116" aria-hidden="true">
        <rect className="av-tile" x="-54" y="-54" width="108" height="108" rx="30" />
        {drawingPath ? (
          <path className="av-loop-body" strokeWidth={strokeWidth} d={drawingPath} />
        ) : (
          <g className="av-loop-body">
            <path d={loopContourPath(loopName)} strokeWidth={strokeWidth} />
            <g className="av-eyes-group">
              <rect className="av-eye" x="-15.5" y="-6.5" width="8.6" height="14.2" rx="4.3" />
              <rect className="av-eye" x="6.9" y="-6.5" width="8.6" height="14.2" rx="4.3" />
            </g>
            <g className="av-eyes-failed">
              <path d="M-16-5 L-6 5 M-6-5 L-16 5" />
              <path d="M6-5 L16 5 M16-5 L6 5" />
            </g>
          </g>
        )}
      </svg>
      {stateDot}
    </span>
  );
};
