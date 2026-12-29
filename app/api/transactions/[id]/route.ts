import { fail } from '@/lib/api/errors';
import { readBody } from '@/lib/api/input';
import { route } from '@/lib/api/route';
import { background, storeDay } from '@/lib/background';
import { logEvent, openForWrite, save, today, type Writer } from '@/lib/data';
import { isKeptBillPayment, monthOf, vnDate } from '@/lib/engine';
import { checkBill, markRow, onSameData, reversalId, reversedBy } from '@/lib/ledger';

/**
 * Marks on a row that is already saved, stored as a copy of the row (see lib/data.ts).
 * - `notSpending` (FR12, BR03): a transfer to another person that is not spending.
 * - `billId` (BR05): this row paid a kept bill; null takes the link off. A row linked days later moves
 *   the amounts of the days after it, because they were too low until then.
 */
export const PATCH = route('transactions/[id]', async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const id = decodeURIComponent((await params).id);
  const { notSpending, billId, paidInFull } = await readBody(req);
  const ctx = await openForWrite(req, 1);
  const find = (c: Writer) => c.txs.find((x) => x.id === id) ?? fail('not_found');

  if (billId !== undefined) {
    if (billId !== null && typeof billId !== 'string') fail('bad_action');
    const after = await onSameData(ctx, (c, guard) => {
      const t = find(c);
      const spending = ['manual', 'transfer_out', 'payment', 'paylater'].includes(t.type);
      if (!spending || reversedBy(id) || c.txs.some((x) => x.id === reversalId(c.uid, id)) || monthOf(vnDate(t.occurredAt)) !== c.plan?.month) fail('not_linkable');
      if (billId === null) {
        if (!t.linked) fail('not_linkable');
      } else {
        if (isKeptBillPayment(t, c.plan)) fail('bill_linked');
        checkBill(c, billId, t.amount, paidInFull === true);
      }
      // A linked row is a payment, so an old "not spending" mark goes away in the same write.
      return save(c, [...guard, markRow(c.uid, { ...t, billId, notSpending: false })]);
    });
    storeDay(after);
    background('link_event', () => logEvent(ctx, 'allowance_quick_add', { action: billId === null ? 'unlink_bill' : 'link_bill', amount: find(after).amount }));
    return today(after);
  }

  if (typeof notSpending !== 'boolean') fail('bad_action');
  const t = find(ctx);
  if (t.type !== 'transfer_out') fail('not_transfer');
  if (t.billId) fail('bill_linked');
  const after = await save(ctx, [markRow(ctx.uid, { ...t, notSpending })]);
  storeDay(after);
  background('mark_event', () => logEvent(ctx, 'allowance_not_spending', { amount: t.amount, value: notSpending }));
  return today(after);
});
