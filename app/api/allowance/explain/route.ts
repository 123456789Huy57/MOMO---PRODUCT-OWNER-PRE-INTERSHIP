import { route } from '@/lib/api/route';
import { loadCtx } from '@/lib/data';
import { explainView } from '@/lib/views';
export const dynamic = 'force-dynamic';

export const GET = route('allowance/explain', async () => explainView(await loadCtx()));
