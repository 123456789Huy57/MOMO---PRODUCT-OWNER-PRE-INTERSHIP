'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ErrorNote, PrimaryButton, SecondaryButton, Sheet, arrows, useClosing } from '@/components/ui';
import { api } from '@/lib/client';
import { addDays, computeDay, floor1000, monthOf, reserveOf, vnd, type EstimateRange, type Plan, type Transaction, type WeeklyEstimate } from '@/lib/engine';

const OPTIONS: { id: EstimateRange; label: string }[] = [
  { id: 'none', label: 'Gần như không có' },
  { id: 'under200', label: 'Dưới 200.000đ' },
  { id: '200to500', label: '200.000đ đến 500.000đ' },
  { id: '500to1000', label: '500.000đ đến 1.000.000đ' },
];
interface Inputs { today: string; plan: Plan | null; txs: Transaction[]; estimates: WeeklyEstimate[] }

/** S7: one-tap weekly estimate of off-MoMo spending (FR13, BR11). */
export default function Sunday() {
  const router = useRouter();
  const { closing, close } = useClosing(() => router.push('/'));
  const [pick, setPick] = useState<EstimateRange>('under200');
  const [err, setErr] = useState('');
  const [x, setX] = useState<Inputs | null>(null);
  useEffect(() => { api<Inputs>('/api/allowance/inputs').then(setX).catch(() => {}); }, []); // only a preview: the question works without it
  const kept = floor1000(reserveOf(pick));
  /** Tomorrow's amount from the same engine, with this answer or without one. */
  const tomorrow = (answer?: EstimateRange) => {
    const day = x && addDays(x.today, 1);
    if (!x?.plan || !day || monthOf(day) !== x.plan.month) return null;
    const est = answer ? [...x.estimates.filter((e) => e.answeredOn !== x.today), { answeredOn: x.today, range: answer }] : x.estimates;
    return computeDay(x.plan, x.txs, est, day).allowance;
  };
  const next = tomorrow(pick), skip = tomorrow();
  const amount = (v: number) => (v > 0 ? `${vnd(v)} mỗi ngày` : 'không còn phần mỗi ngày');
  async function save(skipped = false) {
    try { await api('/api/estimates', { method: 'POST', json: skipped ? { skipped: true } : { range: pick } }); close(); }
    catch (e) { setErr((e as Error).message); }
  }
  return (
    <Sheet label="Ước lượng tuần này" onClose={close} closing={closing}>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-[20px] leading-7">Tuần này bạn tiêu ngoài MoMo khoảng bao nhiêu?</h1>
        <p className="text-body text-hint">Tính cả khoản bạn đã tự ghi: tiền mặt, chuyển khoản ngân hàng, thẻ. Không tính hóa đơn đã giữ sẵn.</p>
      </div>
      <div role="radiogroup" aria-label="Khoảng tiền" onKeyDown={arrows(OPTIONS.map((o) => o.id), pick, setPick)} className="flex flex-col gap-2">
        {OPTIONS.map((o) => (
          <button key={o.id} type="button" role="radio" aria-checked={pick === o.id} tabIndex={pick === o.id ? 0 : -1} onClick={() => setPick(o.id)}
            className={`flex min-h-[52px] items-center justify-between rounded-m border px-4 text-left ${pick === o.id ? 'border-primary bg-selected' : 'border-line2'}`}>
            <span className="text-header font-semibold">{o.label}</span>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${pick === o.id ? 'border-primary' : 'border-[#B9B9B9]'}`}>
              {pick === o.id && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
            </span>
          </button>
        ))}
      </div>
      <section aria-label="Từ ngày mai" aria-live="polite" className="num flex min-h-[92px] flex-col gap-1 rounded-m bg-tonal p-3.5 text-body text-ink2">
        <span>{kept === 0 ? 'Tuần này chỉ trừ các khoản bạn đã tự ghi. Tuần sau không giữ thêm.' : `Tuần này được trừ theo mức đó. Tuần sau MoMo giữ lại khoảng ${vnd(kept)} mỗi ngày.`}</span>
        {next !== null && <span>Từ ngày mai: <strong>{amount(next)}</strong>.</span>}
      </section>
      <p className="num text-desc text-hint">Nếu bỏ qua, MoMo {x?.estimates.length === 0 ? 'chưa giữ tiền cho khoản nào ngoài MoMo' : 'dùng câu trả lời gần nhất'}{skip !== null ? `. Từ ngày mai: ${amount(skip)}` : ''}. Tiền mặt thật cao hơn mức giữa của khoảng bạn chọn thì con số vẫn cao hơn thực tế.</p>
      {err && <ErrorNote message={err} />}
      <div className="flex gap-2.5">
        <SecondaryButton onClick={() => save(true)}>Bỏ qua tuần này</SecondaryButton>
        <PrimaryButton net onClick={() => save(false)}>Lưu</PrimaryButton>
      </div>
    </Sheet>
  );
}
