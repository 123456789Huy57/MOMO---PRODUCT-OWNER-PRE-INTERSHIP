import { Suspense } from 'react';
import Overview, { OverviewWaiting, type State } from '@/components/Overview';
import { loadCtx } from '@/lib/data';
import { errorKind, log } from '@/lib/log';
import { overview } from '@/lib/views';
import { currentVisitor, type Visitor } from '@/lib/visitor';

export const dynamic = 'force-dynamic'; // the amount depends on who is looking

/** The amount is in the first HTML. When the database does not answer, the screen itself asks again and says so. */
async function Filled({ who }: { who: Visitor }) {
  let initial: State | null = null;
  try { initial = overview(await loadCtx(who)); } catch (e) { log('error', { event: 'page', route: '/', kind: errorKind(e) }); }
  return <Overview initial={initial} />;
}

export default async function Home() {
  const who = await currentVisitor();
  // Without stored data there is nothing to wait for. With it, the frame shows while the database answers.
  return who.uid ? <Suspense fallback={<OverviewWaiting />}><Filled who={who} /></Suspense> : <Filled who={who} />;
}
