import type { WeftView } from '../types/protocol';

export const WEFT_VERSION = 2;

export interface WeftPress {
  action?: string;
  value?: unknown;
  handler?: string;
  keep?: string;
  filter?: string;
  confirm?: string;
  submit?: boolean;
  drop?: boolean;
}

export interface WeftRenderOpts {
  onPress?: (press: WeftPress, value: unknown, nodeId?: string) => boolean | void;
  upload?: (file: File) => Promise<{
    file: string;
    name: string;
    mime: string;
    size: number;
    width?: number;
    height?: number;
  }>;
  accent?: string;
  files?: Record<string, string>;
  sound?: boolean;
  message?: string;
  reply?: boolean;
  live?: {
    act: (command: string, live: Record<string, unknown>) => void;
  };
  tiles?: string;
}

export interface WeftFramePayload {
  t?: string;
  message?: string;
  view?: string;
  app?: string;
  rev?: number;
  base?: number;
  ops?: unknown[];
  tree?: Record<string, unknown>;
}

export interface WeftInvalidPayload {
  message?: string;
  view?: string;
  app?: string;
  node?: string;
  errors?: Record<string, string>;
}

export interface WeftApi {
  render: (view: WeftView, root: HTMLElement, opts?: WeftRenderOpts) => void;
  frame: (root: HTMLElement, frame: WeftFramePayload) => boolean;
  invalid: (root: HTMLElement, errors: Record<string, string>) => void;
  lint: (root: HTMLElement) => { kind: string; node: string; text: string }[];
  copy: (frame: Record<string, unknown>, files?: (sha: string) => string) => Promise<boolean>;
  sound: (frame: Record<string, unknown>) => void;
}

declare global {
  interface Window {
    weft?: WeftApi;
  }
}

export function getWeft(): WeftApi | null {
  return typeof window !== 'undefined' && window.weft ? window.weft : null;
}

let loadingWeft: Promise<WeftApi | null> | null = null;

/** Waits for /weft.js (loaded via defer script) or injects a same-origin script tag if needed. */
export function ensureWeft(): Promise<WeftApi | null> {
  const ready = getWeft();
  if (ready) return Promise.resolve(ready);
  if (typeof document === 'undefined') return Promise.resolve(null);
  if (loadingWeft) return loadingWeft;
  loadingWeft = new Promise<WeftApi | null>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="/weft.js"]');
    const done = () => {
      loadingWeft = null;
      resolve(getWeft());
    };
    if (existing) {
      if (getWeft()) {
        done();
        return;
      }
      existing.addEventListener('load', done, { once: true });
      existing.addEventListener('error', done, { once: true });
      // Fallback timer in case defer already finished or failed before listeners attached.
      window.setTimeout(done, 1500);
      return;
    }
    const script = document.createElement('script');
    script.src = '/weft.js';
    script.async = true;
    script.addEventListener('load', done, { once: true });
    script.addEventListener('error', done, { once: true });
    document.head.appendChild(script);
  });
  return loadingWeft;
}

/** Collects every file SHA referenced by img, media or canvas nodes inside a Weft tree. */
export function collectWeftFileShas(tree: unknown): string[] {
  const found = new Set<string>();
  const shaOk = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{16,}$/i.test(v);
  const walk = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    const obj = node as Record<string, unknown>;
    if ((obj.t === 'img' || obj.t === 'media') && shaOk(obj.file)) {
      found.add(obj.file.toLowerCase());
    }
    if (obj.t === 'canvas' && Array.isArray(obj.ops)) {
      for (const op of obj.ops) {
        if (op && typeof op === 'object') {
          const file = (op as Record<string, unknown>).file ?? (op as Record<string, unknown>).image;
          if (shaOk(file)) found.add(file.toLowerCase());
        }
      }
    }
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'ops' || k === 'runs' || k === 's' || k === 'v') continue;
      walk(v);
    }
  };
  walk(tree);
  return [...found];
}

export function viewNeedsWatch(view: WeftView): boolean {
  return Boolean(
    view.logic ||
      view.live ||
      (view.bind && Object.keys(view.bind).length > 0) ||
      (view.asks && view.asks.length > 0) ||
      (view.data_errors && Object.keys(view.data_errors).length > 0)
  );
}

export function viewKey(target: { message?: string; view?: string; app?: string }): string {
  if (target.app) return `app:${target.app}`;
  return `msg:${target.message || ''}:${target.view || ''}`;
}

type FrameListener = (frame: WeftFramePayload) => void;
type InvalidListener = (payload: WeftInvalidPayload) => void;

const frameListeners = new Map<string, Set<FrameListener>>();
const invalidListeners = new Map<string, Set<InvalidListener>>();

export function subscribeWeftFrame(key: string, fn: FrameListener): () => void {
  let set = frameListeners.get(key);
  if (!set) {
    set = new Set();
    frameListeners.set(key, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
    if (set && set.size === 0) frameListeners.delete(key);
  };
}

export function publishWeftFrame(frame: WeftFramePayload): void {
  const key = viewKey(frame);
  const set = frameListeners.get(key);
  if (!set) return;
  for (const fn of set) fn(frame);
}

export function subscribeWeftInvalid(key: string, fn: InvalidListener): () => void {
  let set = invalidListeners.get(key);
  if (!set) {
    set = new Set();
    invalidListeners.set(key, set);
  }
  set.add(fn);
  return () => {
    set?.delete(fn);
    if (set && set.size === 0) invalidListeners.delete(key);
  };
}

export function publishWeftInvalid(payload: WeftInvalidPayload): void {
  const key = viewKey(payload);
  const set = invalidListeners.get(key);
  if (!set) return;
  for (const fn of set) fn(payload);
}

export interface WatchedView {
  message: string;
  view: string;
}

const watched = new Map<string, WatchedView>();
const watchListeners = new Set<() => void>();

export function setViewVisible(message: string, view: string, visible: boolean): void {
  if (!message || !view) return;
  const key = `${message}:${view}`;
  const had = watched.has(key);
  if (visible && !had) {
    watched.set(key, { message, view });
    for (const fn of watchListeners) fn();
  } else if (!visible && had) {
    watched.delete(key);
    for (const fn of watchListeners) fn();
  }
}

export function getWatchedViews(): WatchedView[] {
  return [...watched.values()];
}

export function clearWatchedViews(): void {
  if (watched.size === 0) return;
  watched.clear();
  for (const fn of watchListeners) fn();
}

export function subscribeWatchedViews(fn: () => void): () => void {
  watchListeners.add(fn);
  return () => {
    watchListeners.delete(fn);
  };
}
