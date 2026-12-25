import { route } from '@/lib/api/route';
import { funnel } from '@/lib/views';
import { currentVisitor } from '@/lib/visitor';
export const dynamic = 'force-dynamic';

export const GET = route('admin/funnel', async () => funnel(await currentVisitor()));
