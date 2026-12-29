import { describe, expect, it } from 'vitest';
import { computeDay, isPartial, matchBills, unpaidBills } from '../../lib/engine';
import { part2Plan, tx } from './helpers';

const bills = part2Plan().bills; // Tiền nhà 3,000,000, Điện 400,000, Internet 200,000
const seen = (label: string, amount: number, from = bills) => matchBills(label, amount, from).map((m) => `${m.bill.billId}${m.sure ? '!' : ''}`);

describe('BR05 which bill a note looks like', () => {
  it.each([
    ['tiền nhà', 3_000_000, ['rent!']], ['tien nha t12', 3_200_000, ['rent!']], ['chủ nhà', 3_000_000, ['rent!']], ['Tiền phòng (chuyển khoản ngân hàng)', 3_000_000, ['rent!']],
    ['tiền điện', 437_000, ['power!']], ['Điện lực', 400_000, ['power!']], ['wifi', 200_000, ['net!']], ['tiền mạng', 220_000, ['net!']],
  ])('%s, %i: the same bill, ticked in advance', (label, amount, want) => expect(seen(label, amount)).toEqual(want));
  it.each([
    ['tiền điện', 700_000, ['power']], // the name fits, the amount is far off
    ['Tiền mặt', 3_000_000, ['rent']], // only the amount fits
  ])('%s, %i: offered, not ticked', (label, amount, want) => expect(seen(label, amount)).toEqual(want));
  it.each([
    ['điện thoại', 150_000], ['điện máy xanh', 5_000_000], ['nhà sách', 120_000], ['sửa nhà', 500_000], ['phở', 50_000], ['mạng xã hội', 30_000], ['', 10_000],
  ])('%s, %i: nothing', (label, amount) => expect(seen(label, amount)).toEqual([]));
  it('two bills that fit are both listed and neither is ticked', () => {
    expect(seen('tiền điện', 200_000)).toEqual(['power', 'net']); // the name of one, the amount of the other
    expect(seen('tiền điện và tiền mạng', 400_000)).toEqual(['power', 'net']);
  });
  it('asks about a part payment below 80%', () => {
    expect([isPartial(2_400_000, bills[0]), isPartial(2_399_999, bills[0])]).toEqual([false, true]);
  });
});

describe('BR05 a bill is paid when more went out than came back', () => {
  const plan = part2Plan();
  it('an undone or fully refunded payment keeps the bill held', () => {
    const paid = tx('2026-11-05', 3_000_000, 'manual', { billId: 'rent' }), back = tx('2026-11-05', 3_000_000, 'refund', { billId: 'rent' });
    expect(unpaidBills(plan, [paid], '2026-11-06').map((b) => b.billId)).toEqual(['power', 'net']);
    expect(unpaidBills(plan, [paid, back], '2026-11-06')).toHaveLength(3);
    expect(computeDay(plan, [paid, back], [], '2026-11-06')).toEqual(computeDay(plan, [], [], '2026-11-06'));
  });
  it('a linked row marked "not spending" does not release the money', () => {
    const t = tx('2026-11-05', 3_000_000, 'transfer_out', { billId: 'rent', notSpending: true });
    expect(computeDay(plan, [t], [], '2026-11-06').R).toBe(3_600_000);
  });
});
