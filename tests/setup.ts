import { vi } from 'vitest';
import { jar, later } from './next-stub';

// Route handlers run outside Next.js here: cookies live in a Map, and after() is collected so a test can wait for it.
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    set: (name: string, value: string) => { jar.set(name, value); },
    delete: (name: string) => { jar.delete(name); },
  }),
}));
vi.mock('next/server', async (load) => ({ ...(await load<typeof import('next/server')>()), after: (work: () => unknown) => { later.push(Promise.resolve().then(work)); } }));
