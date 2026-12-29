'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { round1000, vnd, type CardState } from '@/lib/engine';
import { track } from '@/lib/client';
import { PlusIcon } from './ui';

// Banknote guilloche lines, after MoMo's 2024 identity built on paper money.
function waves() {
  const out: string[] = [];
  for (let i = 0; i < 12; i++) {
    const amp = 9 + i * 0.6, off = -10 + i * 19, ph = i * 0.55;
    let d = '';
    for (let x = -10; x <= 440; x += 6) {
      const y = off + amp * Math.sin(x / 38 + ph) + 5 * Math.sin(x / 13 + ph * 1.7);
      d += (x === -10 ? 'M' : ' L') + x + ',' + y.toFixed(1);
    }
    out.push(d);
  }
  return out;
}
const WAVES = waves();

const THEME: Record<CardState, { box: string; line: string; chip: string; track: string; bar: string; btn: string }> = {
  normal: { box: 'text-white', line: 'rgba(255,255,255,0.14)', chip: 'bg-white/20', track: 'bg-white/30', bar: 'bg-white', btn: 'bg-white text-brand' },
  low: { box: 'bg-tonal text-ink border border-[#FBD5EA]', line: 'rgba(235,47,150,0.12)', chip: 'bg-white', track: 'bg-ink/10', bar: 'bg-[#727272]', btn: 'bg-solid text-white' },
  usedup: { box: 'bg-white text-ink border border-line', line: 'rgba(48,50,51,0.06)', chip: 'bg-page', track: 'bg-ink/10', bar: 'bg-[#727272]', btn: 'bg-solid text-white' },
  exhausted: { box: 'bg-white text-ink border border-line', line: 'rgba(48,50,51,0.06)', chip: 'bg-page', track: 'bg-ink/10', bar: 'bg-[#727272]', btn: 'bg-solid text-white' },
  notsetup: { box: 'bg-white text-ink border border-pinkline', line: 'rgba(235,47,150,0.08)', chip: 'bg-tonal', track: 'bg-ink/10', bar: 'bg-primary', btn: 'bg-solid text-white' },
};

export interface Carry { from: string; budget: number; goal: number; left: number }

export interface CardData {
  state: CardState; allowance: number; remaining: number; spentToday: number; left: number; D: number; date: string; tomorrow?: number | null; reviewOffer?: boolean;
}

// What this person last saw today. After a payment the card starts from that amount, so the change is visible.
let seen: { who: string; date: string; remaining: number; usedPct: number } | null = null;

export default function AllowanceCard({ data, who = '', trackView = true, carry = null, onCarry, carrying = false }: {
  data: CardData; who?: string; trackView?: boolean; carry?: Carry | null; onCarry?: () => void; carrying?: boolean;
}) {
  const t = THEME[data.state];
  const day = Number(data.date.slice(8, 10));
  const usedPct = data.allowance > 0 ? Math.min(100, Math.max(0, Math.round(((data.allowance - data.remaining) / data.allowance) * 100))) : 0;
  const [shown, setShown] = useState(() => (seen && seen.who === who && seen.date === data.date ? seen : { remaining: data.remaining, usedPct }));
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    seen = { who, date: data.date, remaining: data.remaining, usedPct };
    if (shown.remaining === data.remaining && shown.usedPct === usedPct) return;
    const id = setTimeout(() => { setChanged(true); setShown({ remaining: data.remaining, usedPct }); }, 140);
    return () => clearTimeout(id);
  }, [who, data.date, data.remaining, usedPct, shown]);
  useEffect(() => {
    if (trackView && data.state !== 'notsetup') {
      const id = setTimeout(() => track('allowance_card_viewed', { state: data.state, amount: data.remaining, days_left: data.D }), 1000);
      return () => clearTimeout(id);
    }
  }, [trackView, data.state, data.remaining, data.D]);

  return (
    <div className={`relative overflow-hidden rounded-l px-4 pb-3 pt-4 shadow-light ${t.box}`}
      style={data.state === 'normal' ? { background: 'linear-gradient(135deg, #A50064 0%, #BC2678 100%)' } : undefined}>
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 430 220" preserveAspectRatio="xMinYMin slice" aria-hidden="true">
        {WAVES.map((d, i) => <path key={i} d={d} fill="none" stroke={t.line} strokeWidth="1" />)}
      </svg>
      <div className="relative flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <span className="text-header-s font-semibold">Tiền tiêu hôm nay</span>
          <span className={`rounded-s px-2 py-0.5 text-desc font-medium ${t.chip}`}>Ngày {day}, còn {data.D} ngày</span>
        </div>

        {(data.state === 'normal' || data.state === 'low') && (
          <>
            <div className="flex flex-col">
              <span className="text-body font-medium">Hôm nay bạn còn tiêu được</span>
              <span className="num font-display text-[40px] leading-[48px]" aria-live="polite"><span key={shown.remaining} className={`inline-block ${changed ? 'a-rise' : ''}`}>{vnd(Math.max(0, shown.remaining))}</span></span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className={`h-1.5 overflow-hidden rounded-full ${t.track}`}>
                <div className={`slide h-1.5 rounded-full ${t.bar}`} style={{ transform: `translateX(${shown.usedPct - 100}%)` }} />
              </div>
              <span className="num text-desc">
                {data.spentToday > 0 ? `Đã tiêu ${vnd(data.spentToday)} trên ${vnd(data.allowance)} của hôm nay` : 'Chưa tiêu khoản nào hôm nay. Phần dư sẽ cộng vào các ngày sau.'}
              </span>
            </div>
          </>
        )}

        {data.state === 'usedup' && (
          <div className="flex flex-col gap-1">
            <span className="font-display text-[20px] leading-7">Bạn đã dùng hết phần hôm nay</span>
            <span className="num text-body">
              {data.tomorrow != null ? <>Ngày mai còn khoảng <strong>{vnd(data.tomorrow)}</strong>. </> : null}
              Phần tiêu thêm đã được chia đều cho các ngày còn lại.
            </span>
          </div>
        )}
        {data.reviewOffer && data.state !== 'exhausted' && (
          <Link href="/settings" className="flex items-center justify-between gap-2 rounded-s bg-white/90 px-3 py-2 text-desc text-ink">
            <span>Bạn đã tiêu quá phần trong ngày nhiều lần tuần này. Xem lại ngân sách tháng?</span>
            <span className="shrink-0 font-bold text-pinkdeep">Xem lại</span>
          </Link>
        )}

        {data.state === 'exhausted' && (
          <div className="flex flex-col gap-2.5">
            <span className="font-display text-[20px] leading-7">{data.left > 0 ? 'Phần còn lại chỉ đủ cho tiền mặt đã ước lượng' : 'Ngân sách tháng này đã dùng hết'}</span>
            {data.left > 0 && <span className="num text-body">Còn {vnd(round1000(data.left))} cho {data.D} ngày, chưa có phần để tiêu thêm qua MoMo.</span>}
            <div className="flex flex-wrap gap-2">
              <Link href="/settings" className="flex h-9 items-center rounded-s bg-solid px-3 text-header-s font-bold text-white">Điều chỉnh ngân sách</Link>
              <Link href="/settings" className="flex h-9 items-center rounded-s border border-primary px-3 text-header-s font-bold text-pinkdeep">Giảm mục tiêu để dành</Link>
            </div>
          </div>
        )}

        {data.state === 'notsetup' && carry && (
          <div className="flex flex-col gap-2.5">
            <span className="font-display text-[20px] leading-7">Dùng lại mức của tháng {Number(carry.from.slice(5))}?</span>
            <span className="num text-body">Ngân sách {vnd(carry.budget)}, để dành {vnd(carry.goal)}.</span>
            <span className="num text-body text-ink2">
              {carry.left >= 0 ? `Tháng ${Number(carry.from.slice(5))} bạn còn dư ${vnd(carry.left)} sau khi trừ để dành và hóa đơn.` : `Tháng ${Number(carry.from.slice(5))} bạn tiêu quá ${vnd(-carry.left)}. Bạn có thể chỉnh lại mức cho sát hơn.`}
            </span>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={onCarry} disabled={carrying} className="press h-12 rounded-s bg-solid px-5 text-header font-bold text-white disabled:opacity-60">{carrying ? 'Đang lưu...' : 'Dùng lại'}</button>
              <Link href="/setup" className="press flex h-12 items-center rounded-s border border-primary px-5 text-header font-bold text-pinkdeep">Chỉnh lại</Link>
            </div>
          </div>
        )}

        {data.state === 'notsetup' && !carry && (
          <div className="flex flex-col gap-2.5">
            <span className="font-display text-[20px] leading-7">Xem mỗi ngày bạn còn tiêu được bao nhiêu</span>
            <span className="text-body">Đặt ngân sách và mục tiêu để dành một lần, MoMo tính phần còn lại mỗi sáng.</span>
            <Link href="/setup" className="flex h-12 items-center justify-center self-start rounded-s bg-solid px-5 text-header font-bold text-white">Bắt đầu thiết lập</Link>
          </div>
        )}

        {(data.state === 'normal' || data.state === 'low' || data.state === 'usedup') && (
          <div className="flex flex-wrap items-center justify-between gap-y-1 border-t pt-2" style={{ borderColor: t.line }}>
            <Link href="/explain" className="flex min-h-9 items-center whitespace-nowrap text-header-s font-semibold underline underline-offset-4">Vì sao là con số này?</Link>
            <Link href="/quick-add" className={`press flex min-h-9 items-center gap-1 whitespace-nowrap rounded-s px-2 text-header-s font-semibold ${t.btn}`}>
              <PlusIcon />Tiêu ngoài MoMo
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
