/*
 * Agents have some life of their own: every second or two one of those in view makes a
 * gesture or looks another way. One timer serves the whole page, so they take turns and
 * at most two overlap. The fewer agents in view, the longer the pause.
 */
export const GESTURES = ['hop', 'wiggle', 'nod', 'peek', 'stretch', 'spin', 'dance', 'tilt', 'jelly'] as const;

/** As long as the slowest gesture in global.css (`av-play-*`), and never longer than two pauses. */
export const GESTURE_MS = 1500;
const PAUSE_SPREAD = 1300;
const GAZES = [[-8, 0], [8, 0], [-6, -6], [6, -6], [0, 5], [0, 0], [0, 0]] as const;

function pause(): number {
  return (inView.size < 3 ? 2600 : inView.size < 6 ? 1700 : 1000) + Math.random() * PAUSE_SPREAD;
}

const inView = new Set<Element>();
let timer: ReturnType<typeof setTimeout> | undefined;
let lastNode: Element | undefined;
let lastGesture = '';

function pick<T>(from: readonly T[]): T | undefined {
  return from[Math.floor(Math.random() * from.length)];
}

function still(): boolean {
  return document.hidden || Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
}

function free(node: Element): boolean {
  return node.getAttribute('data-state') === 'idle' && !node.hasAttribute('data-play') && Boolean(node.querySelector('.av-figure'));
}

function start(node: Element, gesture: string) {
  lastNode = node;
  lastGesture = gesture;
  node.setAttribute('data-play', gesture);
  setTimeout(() => node.removeAttribute('data-play'), GESTURE_MS);
}

/** The eyes move to another spot and stay there until the next look. */
function look(node: Element | undefined) {
  const eyes = node?.querySelector<SVGElement>('.av-eyes-group');
  const gaze = pick(GAZES);
  if (!eyes || !gaze) return;
  eyes.style.setProperty('--gaze-x', `${gaze[0]}px`);
  eyes.style.setProperty('--gaze-y', `${gaze[1]}px`);
}

function play() {
  timer = undefined;
  if (!still()) {
    const idle = [...inView].filter(free);
    const others = idle.filter(node => node !== lastNode);
    const node = pick(others.length ? others : idle);
    if (node) start(node, pick(GESTURES.filter(name => name !== lastGesture)) || 'hop');
    look(pick(idle.filter(other => other !== node)));
  }
  plan();
}

/** An agent under the pointer says hello. */
export function greetAvatar(node: Element) {
  if (free(node) && !still()) start(node, 'hop');
}

function plan() {
  if (timer !== undefined || !inView.size) return;
  timer = setTimeout(play, pause());
}

export function avatarInView(node: Element, visible: boolean) {
  if (visible) inView.add(node);
  else {
    inView.delete(node);
    node.removeAttribute('data-play');
    if (lastNode === node) lastNode = undefined;
  }
  if (!inView.size && timer !== undefined) {
    clearTimeout(timer);
    timer = undefined;
  }
  plan();
}
