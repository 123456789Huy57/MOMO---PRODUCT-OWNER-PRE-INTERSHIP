import type { Transaction, TxType, WeeklyEstimate } from './engine';

// Three test personas with SYNTHETIC data (fixed seed, so every run is identical).
// They are designed to exercise groups of business rules, not to describe real users.
// This file is the starting point of every visitor; the database only stores what a visitor adds.

export const PERSONAS = ['trang', 'khoa', 'hanh'] as const;
export type PersonaId = (typeof PERSONAS)[number];
export const isPersona = (v: unknown): v is PersonaId => (PERSONAS as readonly unknown[]).includes(v);

/** A row of the transactions table, as the app uses it. */
export type LedgerTx = Transaction & { merchant: string; category: string; /** The visitor linked it to a bill, so the visitor can take the link off. */ linked?: boolean };
export interface Bill { id: string; payee: string; due_day: number; amount: number }
export interface StoredPlan { month: string; budget: number; goal: number; status: 'active' | 'off'; bills: { id: string; amount: number; kept: boolean }[]; past: { changedOn: string; budget: number; goal: number }[] }
export interface Persona {
  id: PersonaId; name: string; note: string; consentAt: string | null; now: string;
  bills: Bill[]; plans: StoredPlan[]; estimates: WeeklyEstimate[]; txs: LedgerTx[];
}

function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const at = (date: string, time: string) => new Date(`${date}T${time}:00+07:00`).toISOString();
const pad = (n: number) => String(n).padStart(2, '0');
const days = (month: string) => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();
const round1000 = (v: number) => Math.round(v / 1000) * 1000;

const MERCHANTS: [string, string][] = [
  ['Cà phê Góc Phố', 'Ăn uống'], ['Quán cơm trưa', 'Ăn uống'], ['Xe công nghệ', 'Đi lại'], ['Siêu thị mini', 'Mua sắm'],
  ['Bánh mì đầu hẻm', 'Ăn uống'], ['Trà sữa', 'Ăn uống'], ['Nhà sách', 'Mua sắm'], ['Cửa hàng tiện lợi', 'Mua sắm'],
];

export const DEMO_TODAY = '2026-11-11';

function build(): Record<PersonaId, Persona> {
  const txs: Record<PersonaId, LedgerTx[]> = { trang: [], khoa: [], hanh: [] };
  let k = 0;
  const add = (user: PersonaId, date: string, time: string, amount: number, type: TxType = 'payment', merchant = '', category = '', billId: string | null = null) =>
    txs[user].push({ id: `${user}-${++k}`, amount, type, source: type === 'manual' ? 'manual' : 'momo', merchant, category, billId, notSpending: false, occurredAt: at(date, time) });

  // ---------- Trang ----------
  const r1 = rng(11);
  for (const month of ['2026-08', '2026-09', '2026-10']) {
    for (let d = 1; d <= days(month); d++) {
      const date = `${month}-${pad(d)}`;
      const n = 1 + Math.floor(r1() * 3);
      for (let i = 0; i < n; i++) {
        const [m, c] = MERCHANTS[Math.floor(r1() * MERCHANTS.length)];
        add('trang', date, `${pad(8 + i * 4)}:${pad(Math.floor(r1() * 59))}`, round1000(34_000 + r1() * 90_000), r1() < 0.12 ? 'manual' : 'payment', m, c);
      }
    }
    add('trang', `${month}-05`, '20:00', 3_000_000, 'manual', 'Chủ nhà', 'Nhà ở', 'rent');
    add('trang', `${month}-20`, '19:00', 400_000, 'payment', 'Điện lực', 'Hóa đơn', 'power');
    add('trang', `${month}-20`, '19:05', 200_000, 'payment', 'Nhà mạng', 'Hóa đơn', 'net');
  }
  // November days 1-10: exactly the worked example of Part 2 (1,600,000đ day-to-day + rent).
  const nov: [number, [string, number][]][] = [
    [1, [['Cà phê Góc Phố', 45_000], ['Quán cơm trưa', 75_000]]], [2, [['Bánh mì đầu hẻm', 25_000], ['Xe công nghệ', 70_000]]],
    [3, [['Siêu thị mini', 140_000], ['Trà sữa', 60_000]]], [4, [['Quán cơm trưa', 60_000], ['Xe công nghệ', 80_000]]],
    [5, [['Nhà sách', 120_000], ['Cà phê Góc Phố', 60_000]]], [6, [['Quán cơm trưa', 55_000], ['Cửa hàng tiện lợi', 80_000]]],
    [7, [['Siêu thị mini', 190_000], ['Trà sữa', 70_000]]], [8, [['Quán cơm trưa', 65_000], ['Xe công nghệ', 85_000]]],
    [9, [['Cà phê Góc Phố', 45_000], ['Siêu thị mini', 130_000]]], [10, [['Quán cơm trưa', 55_000], ['Xe công nghệ', 40_000], ['Siêu thị mini', 50_000]]],
  ];
  for (const [d, items] of nov) {
    items.forEach(([m, v], i) => add('trang', `2026-11-${pad(d)}`, `${pad(9 + i * 5)}:1${i}`, v, 'payment', m, MERCHANTS.find((x) => x[0] === m)?.[1] ?? ''));
  }
  add('trang', '2026-11-05', '20:00', 3_000_000, 'manual', 'Chủ nhà', 'Nhà ở', 'rent');

  // ---------- Khoa ----------
  const r2 = rng(22);
  for (const month of ['2026-08', '2026-09', '2026-10', '2026-11']) {
    const last = month === '2026-11' ? 10 : days(month);
    add('khoa', `${month}-01`, '10:00', 2_000_000, 'topup', 'Nạp từ ngân hàng', '');
    add('khoa', `${month}-15`, '10:00', 1_000_000, 'topup', 'Nạp từ ngân hàng', '');
    if (month !== '2026-11') add('khoa', `${month}-15`, '11:00', 100_000, 'payment', 'Nhà mạng', 'Hóa đơn', 'phone');
    for (let d = 1; d <= last; d++) {
      const n = 2 + Math.floor(r2() * 4);
      for (let i = 0; i < n; i++) {
        const [m, c] = MERCHANTS[Math.floor(r2() * MERCHANTS.length)];
        add('khoa', `${month}-${pad(d)}`, `${pad(7 + i * 3)}:${pad(Math.floor(r2() * 59))}`, round1000(12_000 + r2() * 38_000), 'payment', m, c);
      }
    }
  }

  // ---------- Hạnh ----------
  const r3 = rng(33);
  for (const month of ['2026-08', '2026-09', '2026-10', '2026-11']) {
    const last = month === '2026-11' ? 10 : days(month);
    for (let d = 1; d <= last; d++) {
      add('hanh', `${month}-${pad(d)}`, '07:30', round1000(120_000 + r3() * 160_000), 'manual', 'Chợ', 'Ăn uống');
      if (r3() < 0.6) {
        const [m, c] = MERCHANTS[Math.floor(r3() * MERCHANTS.length)];
        add('hanh', `${month}-${pad(d)}`, '17:20', round1000(30_000 + r3() * 150_000), 'payment', m, c);
      }
    }
    add('hanh', `${month}-10`, '09:00', 2_500_000, 'payment', 'Trường học', 'Giáo dục', 'school');
    if (month !== '2026-11') add('hanh', `${month}-22`, '09:00', 700_000, 'payment', 'Điện lực', 'Hóa đơn', 'power2');
  }
  add('hanh', '2026-11-10', '20:30', 500_000, 'transfer_out', 'Chuyển cho chị Lan', 'Chuyển tiền');

  const now = at(DEMO_TODAY, '08:00'), consentAt = at('2026-11-01', '09:00');
  const plan = (budget: number, goal: number, bills: Bill[]): StoredPlan => ({ month: '2026-11', budget, goal, status: 'active', bills: bills.map((b) => ({ id: b.id, amount: b.amount, kept: true })), past: [] });
  const trang: Bill[] = [{ id: 'rent', payee: 'Tiền nhà', due_day: 5, amount: 3_000_000 }, { id: 'power', payee: 'Điện', due_day: 20, amount: 400_000 }, { id: 'net', payee: 'Internet', due_day: 20, amount: 200_000 }];
  const hanh: Bill[] = [{ id: 'school', payee: 'Học phí', due_day: 10, amount: 2_500_000 }, { id: 'power2', payee: 'Điện', due_day: 22, amount: 700_000 }];
  return {
    trang: { id: 'trang', name: 'Trang', note: 'Nhân viên văn phòng, lương cố định. Đã thiết lập; dùng ví dụ của Part 2.', consentAt, now, bills: trang, plans: [plan(8_000_000, 1_000_000, trang)], estimates: [], txs: txs.trang },
    khoa: { id: 'khoa', name: 'Khoa', note: 'Sinh viên, nhiều giao dịch nhỏ. Chưa thiết lập.', consentAt: null, now, bills: [{ id: 'phone', payee: 'Cước điện thoại', due_day: 15, amount: 100_000 }], plans: [], estimates: [], txs: txs.khoa },
    hanh: { id: 'hanh', name: 'Hạnh', note: 'Phụ huynh, chi nhiều tiền mặt. Đã thiết lập, có ước lượng tuần.', consentAt, now, bills: hanh, plans: [plan(12_000_000, 2_000_000, hanh)], estimates: [{ answeredOn: '2026-11-08', range: '500to1000' }], txs: txs.hanh },
  };
}

let all: Record<PersonaId, Persona> | null = null;
/** Shared by every request, so callers must not change it. */
export const persona = (id: PersonaId): Persona => (all ??= build())[id];
