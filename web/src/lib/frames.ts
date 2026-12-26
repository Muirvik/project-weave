import { useSyncExternalStore } from 'react';
import type { BrowserFrame } from '../types/protocol';

/**
 * Live browser pictures come up to twelve times a second. They live outside the
 * app's shared state so that only the panel showing them draws again.
 */
const frames = new Map<string, BrowserFrame>();
const listeners = new Set<() => void>();

function changed(): void {
  for (const fn of listeners) fn();
}

function release(frame?: BrowserFrame): void {
  if (frame?.url.startsWith('blob:')) URL.revokeObjectURL(frame.url);
}

export function setFrame(frame: BrowserFrame): void {
  release(frames.get(frame.agent));
  frames.set(frame.agent, frame);
  changed();
}

export function clearFrame(agent: string): void {
  if (!frames.has(agent)) return;
  release(frames.get(agent));
  frames.delete(agent);
  changed();
}

export function clearFrames(): void {
  for (const frame of frames.values()) release(frame);
  frames.clear();
  changed();
}

export function frameCount(): number {
  return frames.size;
}

export function useBrowserFrame(agent: string): BrowserFrame | undefined {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    () => frames.get(agent)
  );
}
