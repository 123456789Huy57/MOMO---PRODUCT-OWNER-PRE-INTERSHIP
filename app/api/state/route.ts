import { route } from '@/lib/api/route';
import { loadCtx } from '@/lib/data';
import { overview } from '@/lib/views';
export const dynamic = 'force-dynamic';

export const GET = route('state', async () => overview(await loadCtx()));
