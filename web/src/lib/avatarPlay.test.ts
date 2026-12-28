// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { avatarInView, GESTURE_MS, GESTURES, greetAvatar } from './avatarPlay';

const nodes: Element[] = [];
function avatar(state = 'idle') {
  const node = document.createElement('span');
  node.setAttribute('data-state', state);
  node.innerHTML = '<svg><g class="av-figure"><g class="av-eyes-group"></g></g></svg>';
  nodes.push(node);
  avatarInView(node, true);
  return node;
}
const playing = () => nodes.filter(node => node.hasAttribute('data-play'));

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => {
  nodes.splice(0).forEach(node => avatarInView(node, false));
  vi.useRealTimers();
});

it('keeps a full page lively, with at most two agents moving at once', () => {
  for (let i = 0; i < 10; i += 1) avatar();
  const started = new Set<string>();
  let before: Element[] = [];
  let turns = 0;
  for (let ms = 0; ms < 60000; ms += 100) {
    vi.advanceTimersByTime(100);
    const now = playing();
    expect(now.length).toBeLessThanOrEqual(2);
    for (const node of now.filter(item => !before.includes(item))) {
      turns += 1;
      started.add(node.getAttribute('data-play') || '');
      expect(GESTURES).toContain(node.getAttribute('data-play'));
    }
    before = now;
  }
  expect(turns).toBeGreaterThanOrEqual(25);
  expect(started.size).toBeGreaterThanOrEqual(5);
  expect(nodes.some(node => node.querySelector<SVGElement>('.av-eyes-group')?.style.getPropertyValue('--gaze-x'))).toBe(true);
});

it('gives a single agent more rest', () => {
  const node = avatar();
  let moving = 0;
  for (let ms = 0; ms < 60000; ms += 100) {
    vi.advanceTimersByTime(100);
    if (node.hasAttribute('data-play')) moving += 100;
  }
  expect(moving).toBeLessThan(60000 * 0.6);
});

it('greets the pointer, unless the agent is busy', () => {
  const node = avatar();
  const busy = avatar('working');
  greetAvatar(node);
  greetAvatar(busy);
  expect(node.getAttribute('data-play')).toBe('hop');
  expect(busy.hasAttribute('data-play')).toBe(false);
});

it('leaves an agent that is busy, out of view or gone alone', () => {
  const busy = avatar('working');
  const gone = avatar();
  avatarInView(gone, false);
  vi.advanceTimersByTime(30000);
  expect(busy.hasAttribute('data-play') || gone.hasAttribute('data-play')).toBe(false);
  avatarInView(busy, false);
  expect(vi.getTimerCount()).toBe(0);
});

it('stops a gesture after its time', () => {
  const node = avatar();
  vi.advanceTimersToNextTimer();
  expect(node.hasAttribute('data-play')).toBe(true);
  vi.advanceTimersByTime(GESTURE_MS);
  expect(node.hasAttribute('data-play')).toBe(false);
});
