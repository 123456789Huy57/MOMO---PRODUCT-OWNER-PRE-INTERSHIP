'use client';
import { useId } from 'react';
import { isPartial, matchBills, vnd, type PlannedBill } from '@/lib/engine';

/** What the user said about one item: a bill, "not a bill" (null), or nothing yet (undefined). */
export interface BillAnswer { picked?: string | null; full?: boolean }
export interface BillChoice { offered: PlannedBill[]; bill: PlannedBill | null; /** Below 80% of what was kept. */ partial: boolean; /** Still to be answered: paid in full or not. */ asking: boolean; linked: boolean }

/** BR05: which bills to offer for an item and which one is chosen. A sure match is ticked in advance and can be changed. */
export function chooseBill(label: string, amount: number, bills: PlannedBill[], said: BillAnswer, only?: PlannedBill): BillChoice {
  const found = only ? [{ bill: only, sure: true }] : matchBills(label, amount, bills);
  const offered = found.map((m) => m.bill);
  const id = said.picked === undefined || (said.picked !== null && !offered.some((b) => b.billId === said.picked)) ? found.find((m) => m.sure)?.bill.billId : said.picked;
  const bill = offered.find((b) => b.billId === id) ?? null, partial = !!bill && amount > 0 && isPartial(amount, bill);
  return { offered, bill, partial, asking: partial && said.full === undefined, linked: !!bill && (!partial || said.full === true) };
}

export default function BillPick({ choice, amount, onChange, fixed = false }: { choice: BillChoice; amount: number; onChange: (a: BillAnswer) => void; fixed?: boolean }) {
  const name = useId(), { offered, bill, partial } = choice;
  if (offered.length === 0) return null;
  const line = 'flex min-h-9 items-center gap-2.5 text-body';
  return (
    <div className="flex flex-col gap-2 rounded-s bg-tonal px-3 py-2">
      {!fixed && (
        <fieldset className="flex flex-col">
          <legend className="text-desc text-ink2">Đây có phải hóa đơn đã giữ sẵn tiền không?</legend>
          {offered.map((b) => (
            <label key={b.billId} className={line}><input type="radio" name={name} checked={bill?.billId === b.billId} onChange={() => onChange({ picked: b.billId })} className="h-6 w-6 shrink-0 accent-primary" /><span className="num">{b.name}, đã giữ {vnd(b.amount)}</span></label>
          ))}
          <label className={line}><input type="radio" name={name} checked={!bill} onChange={() => onChange({ picked: null })} className="h-6 w-6 shrink-0 accent-primary" />Không, khoản chi khác</label>
        </fieldset>
      )}
      {bill && partial && (
        <fieldset className="flex flex-col">
          <legend className="num text-desc text-ink2">Đã giữ {vnd(bill.amount)}, khoản này {vnd(amount)}. {bill.name} đã trả đủ chưa?</legend>
          {([[true, 'Đã trả đủ'], [false, 'Còn trả tiếp']] as const).map(([v, l]) => (
            <label key={l} className={line}><input type="radio" name={`${name}f`} checked={choice.asking ? false : choice.linked === v} onChange={() => onChange({ picked: bill.billId, full: v })} className="h-6 w-6 shrink-0 accent-primary" />{l}</label>
          ))}
        </fieldset>
      )}
      {bill && !choice.asking && (
        <p className="num text-desc text-ink2">
          {!choice.linked ? `Khoản này được trừ như một khoản chi. ${bill.name} vẫn được giữ đủ ${vnd(bill.amount)}.`
            : amount === bill.amount ? 'Tiền này đã giữ sẵn nên số hôm nay không đổi.'
            : amount < bill.amount ? `Trả ít hơn số đã giữ: ${vnd(bill.amount - amount)} trở lại ngân sách từ ngày mai.`
            : `Trả nhiều hơn số đã giữ: ${vnd(amount - bill.amount)} chia đều cho các ngày còn lại từ ngày mai.`}
        </p>
      )}
    </div>
  );
}
