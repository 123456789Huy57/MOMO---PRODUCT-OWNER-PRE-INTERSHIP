'use client';
import { useEffect } from 'react';
import { useOnline } from '@/lib/online';

/** Says that the network is gone, and keeps links from leaving for a screen that cannot load. */
export default function OfflineBar() {
  const online = useOnline();
  useEffect(() => {
    if (online) return;
    const stay = (e: MouseEvent) => { if ((e.target as Element | null)?.closest?.('a[href^="/"]')) { e.preventDefault(); e.stopPropagation(); } };
    document.addEventListener('click', stay, true);
    return () => document.removeEventListener('click', stay, true);
  }, [online]);
  return (
    <div role="status" className="sticky top-0 z-50">
      {!online && <p className="bg-ink px-4 py-2 text-body text-white">Mất mạng. Số trên màn hình là lúc tải gần nhất. Chuyển màn hình và ghi khoản mới cần có mạng.</p>}
    </div>
  );
}
