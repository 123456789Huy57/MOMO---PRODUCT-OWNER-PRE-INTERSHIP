'use client';
import Link from 'next/link';
import { useState } from 'react';
import { api } from '@/lib/client';
import { CloseIcon, ErrorNote, Sheet } from './ui';

const PERSONAS = [
  { id: 'trang', name: 'Trang', note: 'Đã thiết lập, dùng ví dụ của Part 2' },
  { id: 'khoa', name: 'Khoa', note: 'Chưa thiết lập, thử luồng thiết lập' },
  { id: 'hanh', name: 'Hạnh', note: 'Chi nhiều tiền mặt, có ước lượng tuần' },
];

/** Demo tools for presenting the prototype; not part of the product. */
export default function DemoBar() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [info, setInfo] = useState<{ user: { id: string; name: string }; now: string } | null>(null);

  function load() {
    setOpen(true); setErr('');
    api<NonNullable<typeof info>>('/api/state').then(setInfo).catch((e) => setErr(e.message));
  }
  async function act(json: Record<string, unknown>, goto = '/') {
    setBusy(true); setErr('');
    try { await api('/api/demo/clock', { method: 'POST', json }); window.location.assign(goto); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const when = info ? new Date(info.now).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';

  return (
    <>
      <button type="button" onClick={load} aria-label="Mở công cụ demo"
        className="fixed right-0 top-[58%] z-30 flex h-11 w-6 items-center justify-end md:right-[calc(50%-215px)]">
        <span className="flex h-11 w-4 items-center justify-center rounded-l-s bg-ink/85 text-white">
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
        </span>
      </button>
      {open && (
        <Sheet label="Công cụ demo" onClose={() => setOpen(false)}>
            <div>
              <div className="flex items-center justify-between">
                <h2 className="text-header font-bold">Công cụ demo</h2>
                <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="flex h-9 w-9 items-center justify-center"><CloseIcon /></button>
              </div>
              <p className="text-desc text-hint">Chỉ dùng khi trình bày. Dữ liệu là giả lập, thao tác của bạn không ảnh hưởng người xem khác.</p>
              {info && <p className="mt-1 text-body">Đang xem: <strong>{info.user.name}</strong>, {when}</p>}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-header-s font-semibold">Người dùng thử</legend>
              {PERSONAS.map((p) => (
                <button key={p.id} type="button" disabled={busy} onClick={() => act({ action: 'persona', persona: p.id })}
                  className={`flex min-h-12 flex-col items-start justify-center rounded-s border px-3 text-left ${info?.user.id === p.id ? 'border-primary bg-selected' : 'border-line'}`}>
                  <span className="text-header-s font-semibold">{p.name}</span>
                  <span className="text-desc text-hint">{p.note}</span>
                </button>
              ))}
            </fieldset>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" disabled={busy} onClick={() => act({ action: 'next-day' })} className="h-12 rounded-s border border-line text-header-s font-semibold">Sang ngày mai</button>
              <button type="button" disabled={busy} onClick={() => act({ action: 'sunday-evening' })} className="h-12 rounded-s border border-line text-header-s font-semibold">Tới 19:00 Chủ nhật</button>
              <button type="button" disabled={busy} onClick={() => act({ action: 'next-month' })} className="h-12 rounded-s border border-line text-header-s font-semibold">Tới đầu tháng sau</button>
              <Link href="/pay" onClick={() => setOpen(false)} className="flex h-12 items-center justify-center rounded-s border border-line text-header-s font-semibold">Thanh toán thử</Link>
              <Link href="/admin/funnel" onClick={() => setOpen(false)} className="col-span-2 flex h-12 items-center justify-center rounded-s border border-line text-header-s font-semibold">Xem event</Link>
            </div>
            <button type="button" disabled={busy} onClick={() => act({ action: 'reset' })} className="h-12 rounded-s text-header-s font-semibold text-hint underline underline-offset-4">Đặt lại dữ liệu của tôi</button>
            {err && <ErrorNote message={err} />}
        </Sheet>
      )}
    </>
  );
}
