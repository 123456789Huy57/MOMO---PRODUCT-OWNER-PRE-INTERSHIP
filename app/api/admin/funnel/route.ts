import { route } from '@/lib/api/route';
import { funnel } from '@/lib/views';
export const dynamic = 'force-dynamic';

export const GET = route('admin/funnel', () => funnel());
