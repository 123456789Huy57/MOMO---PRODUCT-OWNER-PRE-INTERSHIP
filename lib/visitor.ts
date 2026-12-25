import { cookies } from 'next/headers';
import { isPersona, type PersonaId } from './personas';

/**
 * Who is looking. `uid` names the persona (trang, khoa, hanh). `sid` is a random number given to a
 * browser the first time it changes something; it separates one visitor's data from another's.
 * Whoever has a sid can see that data, so only a hash of it reaches the database and the log.
 */
export interface Visitor { persona: PersonaId; uid: string | null }

const SID = /^[0-9a-f]{32}$/;
const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');

async function idOf(persona: PersonaId, sid: string) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sid)));
  return `${persona}~${hex(hash).slice(0, 24)}`;
}

/** Name used in events of someone who has not changed anything yet. */
export const anonymous = (persona: PersonaId) => `${persona}~khach`;

export async function currentVisitor(): Promise<Visitor> {
  const jar = await cookies();
  const who = jar.get('uid')?.value, sid = jar.get('sid')?.value;
  const persona = isPersona(who) ? who : 'trang';
  return { persona, uid: sid && SID.test(sid) ? await idOf(persona, sid) : null };
}

/** The same, but a browser without a sid gets one. Only for requests that store something. */
export async function writingVisitor(): Promise<Visitor & { uid: string }> {
  const v = await currentVisitor();
  if (v.uid) return { ...v, uid: v.uid };
  const sid = hex(crypto.getRandomValues(new Uint8Array(16)));
  (await cookies()).set('sid', sid, { path: '/', sameSite: 'lax', httpOnly: true, secure: process.env.VERCEL === '1', maxAge: 30 * 86_400 });
  return { persona: v.persona, uid: await idOf(v.persona, sid) };
}

export async function choosePersona(persona: PersonaId) {
  (await cookies()).set('uid', persona, { path: '/', sameSite: 'lax' });
}

/** A fresh start: the browser forgets its sid. Rows already stored stay where they are, and nobody can reach them. */
export async function startOver() {
  (await cookies()).delete('sid');
}
