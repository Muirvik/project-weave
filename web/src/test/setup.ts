// Node 25 and later have an own, empty `localStorage` that hides the one of jsdom.
const page = (globalThis as { jsdom?: { window: Window } }).jsdom;
if (page && !globalThis.localStorage) {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: page.window.localStorage });
}
export {};
