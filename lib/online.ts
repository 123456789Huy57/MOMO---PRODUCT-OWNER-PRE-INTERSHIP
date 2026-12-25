'use client';
import { useSyncExternalStore } from 'react';

const listen = (f: () => void) => {
  window.addEventListener('online', f); window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};
/** False only when the device itself says it has no network. */
export const useOnline = () => useSyncExternalStore(listen, () => navigator.onLine, () => true);
