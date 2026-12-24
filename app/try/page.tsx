'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { CloseIcon, ErrorNote, PrimaryButton, Sheet, useClosing } from '@/components/ui';
import { api, track } from '@/lib/client';
import { tryPurchase, vnd, type Plan, type Transaction, type TryResult, type WeeklyEstimate } from '@/lib/engine';

interface Inputs { today: string; plan: Plan | null; txs: Transaction[]; estimates: WeeklyEstimate[] }
const PRESETS = [50_000, 150_000, 500_000];
const orNone = (v: number, none: string) => (v > 0 ? vnd(v) : none);

function sentence(r: TryResult) {
  if (r.outcome === 'over_month') return 'Khoản này lớn hơn phần còn lại của tháng, sau khi đã giữ tiền để dành và hóa đơn.';
  if (r.nextAfter === null || r.nextBefore === null) return 'Hôm nay là ngày cuối tháng nên không còn ngày sau để chia.';
  if (r.outcome === 'over_today') return `Phần quá được chia đều cho ${r.daysAfterToday} ngày còn lại của tháng.`;
  return r.nextBefore === r.nextAfter ? 'Số tiền của các ngày sau gần như không đổi.' : `Các ngày sau giảm khoảng ${vnd(r.nextBefore - r.nextAfter)} mỗi ngày so với không mua.`;
}

/** Added on 25 December 2026, after the case: see what a purchase does to today and the days after. Nothing is saved. */
export default function TryPage() {
  const router = useRouter();
  const { closing, close } = useClosing(() => router.push('/'));
  const [x, setX] = useState<Inputs | null>(null);
  const [err, setErr] = useState('');
  const [amount, setAmount] = useState(0);
  useEffect(() => { api<Inputs>('/api/allowance/inputs').then(setX).catch((e) => setErr(e.message)); }, []);

  const r = x?.plan && amount > 0 ? tryPurchase(x.plan, x.txs, x.estimates, x.today, amount) : null;
  const outcome = r?.outcome;
  // One event per outcome and visit, once the amount has stopped changing. The amount itself is not sent.
  const sent = useRef(new Set<string>());
  useEffect(() => {
    if (!outcome || sent.current.has(outcome)) return;
    const id = setTimeout(() => { sent.current.add(outcome); track('allowance_tried', { outcome }); }, 1200);
    return () => clearTimeout(id);
  }, [outcome, amount]);

  return (
    <Sheet label="Thử trước một khoản" onClose={close} closing={closing}>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-header-m">Thử trước một khoản</h1>
        <button type="button" aria-label="Đóng" onClick={close} className="flex h-11 w-11 items-center justify-center"><CloseIcon /></button>
      </div>
      {err && <ErrorNote message={err} />}
      {x && !x.plan && <p className="text-body">Bạn chưa thiết lập tiền tiêu hôm nay cho tháng này. <Link href="/setup" className="font-semibold text-pinkdeep underline">Bắt đầu thiết lập</Link></p>}
      {(x ? x.plan : !err) && (
        <>
          <label className="flex flex-col gap-1 text-desc text-hint">Khoản sắp mua khoảng bao nhiêu?
            <input inputMode="numeric" value={amount ? vnd(amount) : ''} placeholder="0đ"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, '');
                // Backspace right after "đ" removes the sign only; take it as removing the last digit.
                const cut = amount && e.target.value === vnd(amount).slice(0, -1) ? digits.slice(0, -1) : digits;
                setAmount(Math.min(50_000_000, Number(cut) || 0));
              }}
              className="num border-b border-primary bg-transparent py-1 font-display text-headline-l text-ink placeholder:text-hint focus:outline-none" />
          </label>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((v) => (
              <button key={v} type="button" onClick={() => setAmount(v)} className="press h-9 rounded-full border border-line2 px-3 text-header-s font-semibold">{vnd(v)}</button>
            ))}
          </div>
          <section aria-label="Kết quả thử" aria-live="polite" className="flex min-h-[218px] flex-col gap-2.5 rounded-m bg-tonal p-4">
            {!r && <p className="my-auto text-center text-body text-ink2">{!x && amount > 0 ? 'Đang tính...' : 'Nhập số tiền để xem hôm nay và các ngày sau còn bao nhiêu.'}</p>}
            {r && (
              <>
                <p key={r.outcome} className="a-rise num font-display text-[20px] leading-7 text-brand">
                  {r.outcome === 'today' ? 'Vừa trong phần hôm nay'
                    : r.outcome === 'over_today' ? `Quá phần hôm nay ${vnd(-r.todayAfter)}`
                    : `Quá phần còn lại của tháng ${vnd(-r.monthLeft)}`}
                </p>
                <table className="num w-full text-body [&_td]:px-0 [&_th]:px-0">
                  <thead><tr className="text-desc text-ink2"><td /><th scope="col" className="pb-1 text-right font-medium">Không mua</th><th scope="col" className="pb-1 text-right font-medium">Nếu mua</th></tr></thead>
                  <tbody>
                    <tr className="border-t border-pinkline"><th scope="row" className="py-2 text-left font-medium">Hôm nay còn</th><td className="text-right">{orNone(r.todayBefore, 'Đã hết')}</td><td className="text-right font-bold">{orNone(r.todayAfter, 'Hết')}</td></tr>
                    {r.nextBefore !== null && r.nextAfter !== null && (
                      <tr className="border-t border-pinkline"><th scope="row" className="py-2 text-left font-medium">Từ mai, mỗi ngày</th><td className="text-right">{orNone(r.nextBefore, 'Đã hết')}</td><td className="text-right font-bold">{orNone(r.nextAfter, 'Hết')}</td></tr>
                    )}
                  </tbody>
                </table>
                <p className="num text-body text-ink2">{sentence(r)}{r.outcome === 'over_month' && <> <Link href="/settings" className="font-semibold text-pinkdeep underline">Xem lại ngân sách</Link></>}</p>
              </>
            )}
          </section>
          <p className="text-desc text-hint">Chỉ tính thử, không lưu giao dịch. Con số giả sử hôm nay bạn không mua thêm khoản nào khác.</p>
          <PrimaryButton onClick={close}>Xong</PrimaryButton>
        </>
      )}
    </Sheet>
  );
}
