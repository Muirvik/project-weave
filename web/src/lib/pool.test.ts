import { describe, expect, it } from 'vitest';
import { remainingPercent, retryText, windowExpired, windowLabel, windowName } from './pool';
import { fnv1a, bodyPath, resolveLoopName } from '../components/AgentAvatar';
import bodies from '../assets/bodies.json';
import type { UsageWindow } from '../types/protocol';

const window = (used: number, resets = 5000): UsageWindow => ({ id: 'session', label: '5 hours', used, resets, state: used === 100 ? 'exhausted' : 'available' });

describe('normalized usage on screen', () => {
  it('shows remaining, low and exhausted percentages', () => {
    expect(remainingPercent(window(42), 1000)).toBe(58);
    expect(remainingPercent(window(86), 1000)).toBe(14);
    expect(remainingPercent(window(100), 1000)).toBe(0);
  });

  it('makes an expired reset unknown, never an old percentage', () => {
    expect(windowExpired(window(100, 1000), 1000)).toBe(true);
    expect(remainingPercent(window(100, 1000), 1000)).toBeNull();
    expect(remainingPercent(window(40, 1000), 1000)).toBeNull();
  });

  it('reads a used up window without a number as nothing left', () => {
    expect(remainingPercent({ id: 'week', label: 'Week', state: 'exhausted', resets: 5000 }, 1000)).toBe(0);
    expect(remainingPercent({ id: 'week', label: 'Week', state: 'exhausted', resets: 1000 }, 1000)).toBeNull();
  });

  it('names a window by its length', () => {
    expect(windowLabel({ id: 's', label: 'x', minutes: 300 })).toBe('5h');
    expect(windowName({ id: 's', label: 'x', minutes: 300 })).toBe('5 hours');
    expect(windowName({ id: 'w', label: 'x', minutes: 10080 })).toBe('Week');
    expect(windowName({ id: 'o', label: 'Monthly', minutes: 0 })).toBe('Monthly');
  });

  it('keeps retryAt separate from reset text', () => {
    expect(retryText(1000)).toContain('New attempt at');
    expect(retryText(0)).toBe('');
  });
});

describe('stable agent characters', () => {
  it('chooses the same figure for the same agent id', () => {
    const agent = { id: 'a_stable', shape: '' };
    expect(resolveLoopName(agent)).toBe(resolveLoopName(agent));
    expect(fnv1a(agent.id)).toBe(fnv1a(agent.id));
    expect(bodyPath('Pip')).toMatch(/^M/);
    expect(bodyPath('no such body')).toBe(bodyPath('Pip'));
  });

  it('shows an older line character as a solid one', () => {
    expect(resolveLoopName({ id: 'a_stable', shape: 'heart' })).toBe('Peach');
  });

  it('uses an explicitly chosen figure instead of the fallback', () => {
    expect(resolveLoopName({ id: 'a_stable', shape: 'Rook' })).toBe('Rook');
  });
});

describe('the drawn agent figures', () => {
  it('answer to the same names as the server and the design folder', () => {
    const source = import.meta.glob('../../../design/loops.json', { eager: true, import: 'default' });
    const names = Object.values(source).map((figures) => Object.keys(figures as object).sort());
    expect(names).toEqual([Object.keys(bodies).sort()]);
  });
});

import { paint, darkEyes } from './format';
import { avatarState } from '../components/AgentAvatar';
it('keeps new silhouettes, legacy ids and readable faces', () => {
  for (const shape of ['Cosmo','Bao','Flora','Ember','Kite','Luna']) expect(resolveLoopName({id:'a',shape})).toBe(shape);
  expect(resolveLoopName({id:'a'})).toBe(Object.keys(bodies)[fnv1a('a') % 15]);
  expect(darkEyes(paint('gold'))).toBe(true);
  expect(darkEyes(paint('#ffffff'))).toBe(true);
  expect(darkEyes(paint('grey'))).toBe(false);
  expect(avatarState('working')).toBe('working');
});
