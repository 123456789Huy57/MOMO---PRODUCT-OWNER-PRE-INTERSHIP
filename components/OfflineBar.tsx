'use client';
import { useOnline } from '@/lib/online';

export default function OfflineBar() {
  const online = useOnline();
  return (
    <div role="status" className="sticky top-0 z-50">
      {!online && <p className="bg-ink px-4 py-2 text-body text-white">Mất mạng. Số trên màn hình là lúc tải gần nhất, chưa ghi được khoản mới.</p>}
    </div>
  );
}
