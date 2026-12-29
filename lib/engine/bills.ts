import type { Plan, PlannedBill, Transaction } from './types';
import { isKeptBillPayment, spendingEffect } from './rules';
import { monthOf, vnDate } from './time';

/** "Tiền Điện!" -> "tien dien": notes are typed with and without accents. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Other names people use for a bill. Whole words only; "điện" must not match "điện thoại". */
const SAME: [RegExp, RegExp][] = [
  [/^(tien )?(nha|phong|tro)$/, /\b(tien|thue|chu|dong) (nha|phong|tro)\b/],
  [/^(tien )?dien$/, /\bdien\b(?! (thoai|may|lanh))/],
  [/^(internet|mang|wifi)$/, /\b(internet|wifi|(tien|cuoc|nha) mang)\b/],
  [/^(cuoc )?dien thoai$/, /\b(dien thoai|cuoc di dong)\b/],
  [/^(hoc phi|tien hoc)$/, /\b(hoc phi|tien hoc|truong hoc)\b/],
];
function sameName(label: string, bill: string) {
  const l = plain(label), b = plain(bill);
  if (!l || !b) return false;
  return SAME.some(([is, says]) => is.test(b) && says.test(l)) || (!SAME.some(([is]) => is.test(b)) && ` ${l} `.includes(` ${b} `));
}

export interface BillMatch { bill: PlannedBill; sure: boolean }

/**
 * BR05: which kept bills a payment looks like. `sure` means same name and an amount within 20%; the
 * screen then ticks it in advance. Name or exact amount alone is only offered. With two or more
 * matches nothing is sure: the user chooses.
 */
export function matchBills(label: string, amount: number, bills: PlannedBill[]): BillMatch[] {
  const found = bills.flatMap((bill) => {
    const name = sameName(label, bill.name), near = Math.abs(amount - bill.amount) <= bill.amount * 0.2;
    return name || amount === bill.amount ? [{ bill, sure: name && near }] : [];
  });
  return found.length > 1 ? found.map((m) => ({ ...m, sure: false })) : found;
}

/** Below 80% of the amount kept, the app asks whether the bill is paid in full. */
export const isPartial = (amount: number, bill: PlannedBill) => amount < bill.amount * 0.8;

/** Spending of this month already saved that looks like the bill but is not linked to one. Newest first. */
export function savedLike<T extends Transaction & { merchant: string }>(bill: PlannedBill, txs: T[], month: string): T[] {
  return txs.filter((t) => ['manual', 'transfer_out', 'payment', 'paylater'].includes(t.type) && !t.billId && monthOf(vnDate(t.occurredAt)) === month
    && matchBills(t.merchant, t.amount, [bill]).length > 0).reverse().slice(0, 3);
}

/** Money that has gone to each kept bill this month before the given date, refunds and undone rows taken off. */
export function paidByBill(plan: Plan, txs: Transaction[], before: string): Map<string, number> {
  const paid = new Map<string, number>();
  for (const t of txs) {
    const d = vnDate(t.occurredAt);
    if (isKeptBillPayment(t, plan) && d < before && monthOf(d) === plan.month) paid.set(t.billId!, (paid.get(t.billId!) ?? 0) + spendingEffect(t));
  }
  return paid;
}
