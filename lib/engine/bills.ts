import type { Plan, PlannedBill, Transaction } from './types';
import { isKeptBillPayment, spendingEffect } from './rules';
import { monthOf, vnDate } from './time';

/** "Tiền Điện!" -> "tien dien": notes are typed with and without accents. */
export const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/**
 * Names of the common bills. `is`: which bill the row is about. `exact`: the whole note, once words about
 * the month and the way of paying are taken off, is one of these. `says`: the note mentions it somewhere.
 */
const NAMES: { is: RegExp; exact: RegExp; says: RegExp }[] = [
  { is: /^(tien )?(nha|phong|tro)$/, exact: /^((tien |thue |tien thue |dong tien |tra tien )(nha|phong|tro)|chu (nha|tro))$/, says: /\b(tien|thue|chu) (nha|phong|tro)\b(?! (hang|sach|thuoc|nghi|hat|tre|trang))/ },
  { is: /^(tien )?dien$/, exact: /^((tien |hoa don |tien hoa don )?dien|dien luc)$/, says: /\bdien\b(?! (thoai|may|lanh|tu))/ },
  { is: /^(internet|mang|wifi)$/, exact: /^((tien |cuoc |hoa don )?(internet|wifi)|(tien |cuoc )mang|nha mang)$/, says: /\b(internet|wifi|(tien|cuoc|nha) mang)\b/ },
  { is: /^(cuoc )?dien thoai$/, exact: /^((tien |cuoc )dien thoai|cuoc di dong|nha mang)$/, says: /\b((tien|cuoc) dien thoai|cuoc di dong)\b/ },
  { is: /^(hoc phi|tien hoc)$/, exact: /^(hoc phi|tien hoc|dong hoc phi)$/, says: /\b(hoc phi|tien hoc|truong hoc)\b/ },
];
/** Words that say when or how it was paid, not what for. */
const HOW = /\b(thang \d{1,2}|thang (nay|truoc)|t\d{1,2}|nam \d{4}|bang the|qua the|ck|chuyen khoan( ngan hang)?|qua ngan hang|tien mat)\b/g;

function nameFit(label: string, bill: string): 'exact' | 'mentioned' | 'unnamed' | 'other' {
  const l = plain(label).replace(HOW, ' ').replace(/\s+/g, ' ').trim(), b = plain(bill);
  if (!l || l === 'khoan chi') return 'unnamed';
  const known = NAMES.find((n) => n.is.test(b));
  if (l === b || known?.exact.test(l)) return 'exact';
  return (known ? known.says.test(l) : ` ${l} `.includes(` ${b} `)) ? 'mentioned' : 'other';
}

export interface BillMatch { bill: PlannedBill; sure: boolean }

/**
 * BR05: which kept bills a note looks like. A wrong tick would release money kept for a bill, so
 * `sure` (ticked in advance) needs the note to be the bill's name and nothing else, and an amount within
 * 20%. A note that only mentions the bill, or has no name but exactly its amount, is offered without a
 * tick. With two or more matches nothing is sure.
 */
export function matchBills(label: string, amount: number, bills: PlannedBill[]): BillMatch[] {
  const found = bills.flatMap((bill) => {
    const fit = nameFit(label, bill.name);
    if (fit === 'exact' || fit === 'mentioned') return [{ bill, sure: fit === 'exact' && Math.abs(amount - bill.amount) <= bill.amount * 0.2 }];
    return fit === 'unnamed' && amount === bill.amount ? [{ bill, sure: false }] : [];
  });
  return found.length > 1 ? found.map((m) => ({ ...m, sure: false })) : found;
}

/** Below 80% of the amount kept, the app asks whether the bill is paid in full. */
export const isPartial = (amount: number, bill: PlannedBill) => amount < bill.amount * 0.8;

/** Spending of this month already saved that looks like the bill but is not linked to one. Newest first. */
export function savedLike<T extends Transaction & { merchant: string }>(bill: PlannedBill, txs: T[], month: string): T[] {
  return txs.filter((t) => ['manual', 'transfer_out', 'payment', 'paylater'].includes(t.type) && !t.billId && monthOf(vnDate(t.occurredAt)) === month
    && (t.amount === bill.amount || matchBills(t.merchant, t.amount, [bill]).length > 0)).reverse().slice(0, 3);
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
