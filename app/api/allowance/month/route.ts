import { route } from '@/lib/api/route';
import { loadCtx } from '@/lib/data';
import { monthView } from '@/lib/views';
export const dynamic = 'force-dynamic';

export const GET = route('allowance/month', async () => monthView(await loadCtx()));
