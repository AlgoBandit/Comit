import { useSyncExternalStore } from 'react';

const subscribe = (cb: () => void) => {
  window.addEventListener('popstate', cb);
  return () => window.removeEventListener('popstate', cb);
};

/** Tiny history router: the app has a dozen flat pages, no nesting. */
export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname);

export function go(path: string) {
  window.history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
}
