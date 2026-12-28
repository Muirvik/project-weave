import React, { useEffect, useMemo, useRef, useState } from 'react';
import bodies from '../assets/bodies.json';
import { fetchAuthBlobUrl } from '../lib/api';
import { avatarInView, greetAvatar } from '../lib/avatarPlay';
import { paint, darkEyes } from '../lib/format';
import { useWeave } from '../state/store';
import type { Agent } from '../types/protocol';
import type { ThreadState } from './ThreadLine';

/*
 * The solid bodies come from Rakazo (https://github.com/elie222/rakazo),
 * Copyright 2026 Rakazo contributors, Apache License 2.0. Weave drew nine of its
 * own, including Dot, Clover, Rook and the six added in round 4. See web/public/licenses.
 */
const BODIES = bodies as Record<string, string>;
export const LOOP_NAMES = Object.keys(BODIES);

type LoopName = string;

/** How far the face sits from the middle, for bodies whose widest part is not there. */
const FACE_Y: Record<string, number> = { Finn: 12, Sprout: 10, Tango: -16, Scout: 3, Peach: -8, Casper: -4, Clover: 4, Cosmo: 6, Ember: 10, Luna: 5 };

/** The older line characters, each shown as the solid body closest to it. */
const OLD_SHAPES: Record<string, LoopName> = {
  loop: 'Biscuit',
  coil: 'Dot',
  bow: 'Clover',
  heart: 'Peach',
  star: 'Bun',
  knot: 'Juniper',
  snail: 'Scout',
  yarn: 'Pip',
};

export function fnv1a(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function bodyPath(name: LoopName): string {
  return BODIES[name] || BODIES.Pip || '';
}

export function resolveLoopName(agent: Pick<Agent, 'id' | 'shape'>): LoopName {
  if (agent.shape && Object.hasOwn(BODIES, agent.shape)) return agent.shape;
  if (agent.shape && Object.hasOwn(OLD_SHAPES, agent.shape)) return OLD_SHAPES[agent.shape] || 'Pip';
  return LOOP_NAMES[fnv1a(agent.id) % 15] || 'Pip';
}

const SAMPLE_PICTURE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#23293A"/><circle cx="32" cy="25" r="11" fill="#E8C7A8"/><path d="M12 60c2-13 11-20 20-20s18 7 20 20" fill="#5D70B8"/></svg>'
  );

export type AvatarState = 'idle' | 'working' | 'waiting' | 'failed';

export function avatarState(state?: ThreadState | AvatarState): AvatarState {
  if (state === 'waiting' || state === 'failed') return state;
  if (state === 'working' || state === 'thinking' || state === 'writing' || state === 'tool') return 'working';
  return 'idle';
}

interface AgentAvatarProps {
  agent: Pick<Agent, 'id' | 'color' | 'shape' | 'drawing' | 'picture'> & { name?: string };
  size?: number;
  state?: ThreadState | AvatarState;
  className?: string;
}

let visibility: IntersectionObserver | undefined;
function observe(node: HTMLSpanElement | null) {
  if (!node || typeof IntersectionObserver === 'undefined') return;
  visibility ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      entry.target.toggleAttribute('data-visible', entry.isIntersecting);
      avatarInView(entry.target, entry.isIntersecting);
    }
  });
  visibility.observe(node);
  return () => {
    visibility?.unobserve(node);
    avatarInView(node, false);
  };
}
export const AgentAvatar: React.FC<AgentAvatarProps> = ({ agent, size = 28, state, className = '' }) => {
  const { session, demoMode } = useWeave();
  const [picture, setPicture] = useState('');
  const visualState = avatarState(state);
  const color = paint(agent.color);
  const last = useRef(visualState);
  const [cheer, setCheer] = useState(false);
  useEffect(() => {
    const done = last.current === 'working' && visualState === 'idle';
    last.current = visualState;
    setCheer(done);
    if (!done) return;
    const timer = setTimeout(() => setCheer(false), 560);
    return () => clearTimeout(timer);
  }, [visualState]);
  const hash = fnv1a(agent.id);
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
    '--eye': darkEyes(color) ? '#191929' : '#fff',
  } as React.CSSProperties;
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
  const drawingPath = !drawn
    ? ''
    : agent.drawing?.length
      ? agent.drawing.map((point, index) => `${index === 0 ? 'M' : 'L'}${point[0] * 48} ${point[1] * 48}`).join(' ')
      : 'M-34 22 C-24-36 10-36 8 6 C6 36-20 34-18 4 C-16-24 22-30 34 18';
  const tilt = (hash % 9) - 4;

  return (
    <span
      className={`agent-avatar ${className}`}
      data-state={visualState}
      ref={observe}
      onPointerEnter={event => greetAvatar(event.currentTarget)}
      data-cheer={cheer || undefined}
      data-loop={drawn ? 'drawn' : loopName}
      style={style}
    >
      <svg viewBox="-58 -58 116 116" aria-hidden="true">
        {drawn ? (
          <>
            <circle className="av-body" r="54" />
            <path className="av-drawing" d={drawingPath} />
          </>
        ) : (
          <g className="av-figure">
            <path className="av-body" d={bodyPath(loopName)} />
            <g transform={`translate(0 ${FACE_Y[loopName] || 0}) rotate(${tilt})`}>
              <g className="av-eyes-group">
                <rect className="av-eye" x="-20" y="-16" width="14" height="32" rx="7" />
                <rect className="av-eye" x="6" y="-16" width="14" height="32" rx="7" />
              </g>
              <g className="av-eyes-failed">
                <path d="M-17-6 L-6 6 M-6-6 L-17 6" />
                <path d="M6-6 L17 6 M17-6 L6 6" />
              </g>
            </g>
          </g>
        )}
      </svg>
      {stateDot}
    </span>
  );
};

type Placed = 'top' | 'top-start' | 'bottom-start' | 'bottom-end';

interface GroupAvatarProps {
  members: AgentAvatarProps['agent'][];
  size?: number;
}

/** A group wears its members: two on a diagonal, three in a triangle, then a count. */
export const GroupAvatar: React.FC<GroupAvatarProps> = ({ members, size = 36 }) => {
  const shown = members.length > 3 ? members.slice(0, 2) : members;
  const places: Placed[] = members.length > 2 ? ['top', 'bottom-start', 'bottom-end'] : ['top-start', 'bottom-end'];
  const mini = Math.round(size * (members.length > 2 ? 0.54 : members.length === 2 ? 0.65 : 1));
  return (
    <span className="group-avatar" style={{ width: size, height: size }} aria-hidden="true">
      {shown.map((member, index) => (
        <span key={member.id} className={`group-avatar-slot is-${places[index]}`}>
          <AgentAvatar agent={member} size={mini} />
        </span>
      ))}
      {members.length > 3 && (
        <span className="group-avatar-slot is-bottom-end group-avatar-more" style={{ width: mini, height: mini }}>
          +{members.length - 2}
        </span>
      )}
    </span>
  );
};
