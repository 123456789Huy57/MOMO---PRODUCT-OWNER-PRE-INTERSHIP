'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import AllowanceCard, { type CardData, type Carry } from '@/components/AllowanceCard';
import { CloseIcon, ErrorNote, Header, PrototypeTag, Section } from '@/components/ui';
import { api, track } from '@/lib/client';
import Tabs from '@/components/Tabs';
import { round1000, vnd, vndShort, VN_OFFSET_MS } from '@/lib/engine';
import { takeFlash, type Flash } from '@/lib/flash';

export interface State {
  user: { id: string; name: string };
  now: string;
  todayDate: string;
  card: CardData;
  eligible: boolean;
  carry: Carry | null;
  month: { budget: number; goal: number; spent: number; estimated: number } | null;
  upcoming: { billId: string; name: string; dueDay: number; amount: number }[];
  paidBills: { id: string; name: string; amount: number; at: string }[];
  week: { date: string; day: number; label: string; allowance: number | null; today: boolean }[];
  recent: { id: string; merchant: string; amount: number; type: string; at: string; counted: boolean; undone: boolean; canUndo: boolean }[];
  goodNews: number | null;
  sundayPrompt: boolean;
}

/** 19:12 10-11, in Vietnam time. Written out by hand so the server and every browser give the same text. */
function timeVN(iso: string) {
  const t = new Date(Date.parse(iso) + VN_OFFSET_MS).toISOString();
  return `${t.slice(11, 16)} ${t.slice(8, 10)}-${t.slice(5, 7)}`;
}

// The first screen of a visit is already filled in by the server. Coming back to it later (Back button,
// a link after paying) may show an older copy, so from then on it always asks again.
let opened = false;

export default function Overview({ initial = null }: { initial?: State | null }) {
  const [s, setS] = useState<State | null>(initial);
  const [err, setErr] = useState('');
  const [hideNews, setHideNews] = useState(false);
  const load = useCallback(() => api<State>('/api/state').then((r) => { setS(r); setErr(''); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { const ready = initial !== null && !opened; opened = true; if (!ready) load(); }, [initial, load]);

  const [flash, setFlash] = useState<Flash | null>(null);
  const [undoing, setUndoing] = useState(false);
  useEffect(() => { const f = takeFlash(); if (f) setFlash(f); }, []);
  useEffect(() => { if (!flash) return; const id = setTimeout(() => setFlash(null), 10_000); return () => clearTimeout(id); }, [flash]);
  /** Repeating it is harmless, so a lost answer needs no special screen. */
  async function undo(ids: string[]) {
    setUndoing(true);
    try { await api('/api/transactions/reverse', { method: 'POST', json: { ids } }); await load(); setFlash({ text: ids.length > 1 ? `Đã hoàn tác ${ids.length} khoản` : 'Đã hoàn tác', undo: [] }); }
    catch (e) { setFlash({ text: (e as Error).message, undo: ids }); }
    setUndoing(false);
  }

  /** BR05: the row stays as ordinary spending and the bill is held again. */
  async function unlink(b: { id: string; name: string }) {
    setUndoing(true);
    try { await api(`/api/transactions/${encodeURIComponent(b.id)}`, { method: 'PATCH', json: { billId: null } }); await load(); setFlash({ text: `Đã bỏ nối. ${b.name} được giữ tiền lại, khoản kia tính là chi tiêu.`, undo: [] }); }
    catch (e) { setFlash({ text: (e as Error).message, undo: [] }); }
    setUndoing(false);
  }

  const [carrying, setCarrying] = useState(false);
  async function useAgain() {
    setCarrying(true);
    try { await api('/api/setup', { method: 'POST', json: { from: 'previous', consent: true } }); await load(); }
    catch (e) { setFlash({ text: (e as Error).message, undo: [] }); }
    setCarrying(false);
  }

  return (
    <main className="flex flex-col pb-24">
      <Header title="Quản lý chi tiêu" back={null} right={<PrototypeTag />} />
      <Tabs active="overview" />
      <div className="flex flex-col gap-3.5 p-4">
        {err && <ErrorNote message={err} onRetry={load} />}
        {!s && !err && <CardPlaceholder />}
        {s && (
          <>
            {s.goodNews && !hideNews && (
              <section role="status" aria-label="Tin tốt" className="flex gap-3 rounded-m bg-white p-3.5 shadow-light">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-m bg-okbg">
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V9M7 13l5-5 5 5" fill="none" stroke="#2A9F47" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /><path d="M5 4h14" stroke="#2A9F47" strokeWidth="2.2" strokeLinecap="round" /></svg>
                </span>
                <div className="flex flex-1 flex-col">
                  <span className="num text-header font-bold">Hôm qua bạn để dành được {vnd(s.goodNews)}</span>
                  <span className="text-body text-ink2">Phần này đã được cộng đều vào các ngày còn lại.</span>
                  <Link href="/settings" className="mt-1 self-start text-desc font-semibold text-hint underline underline-offset-4">Tắt loại thông báo này</Link>
                </div>
                <button type="button" aria-label="Đóng thông báo" className="flex h-9 w-9 items-center justify-center text-hint"
                  onClick={() => { setHideNews(true); track('allowance_goodnews_opened', { amount_saved: s.goodNews }); }}>
                  <CloseIcon size={16} />
                </button>
              </section>
            )}

            {s.sundayPrompt && (
              <Link href="/sunday" className="flex items-center justify-between rounded-m bg-white p-3.5 shadow-light">
                <span className="flex flex-col">
                  <span className="text-header-s font-semibold">Ước lượng chi ngoài MoMo tuần này</span>
                  <span className="text-desc text-hint">Một câu hỏi, chỉ cần ước lượng</span>
                </span>
                <span className="rounded-s bg-solid px-3 py-2 text-header-s font-bold text-white">Trả lời</span>
              </Link>
            )}

            {!s.eligible && !s.carry && s.card.state === 'notsetup' ? (
              <Section label="Chưa đủ điều kiện">
                <p className="text-body">Tính năng đang mở cho người dùng có từ 15 giao dịch MoMo trong 30 ngày gần nhất.</p>
              </Section>
            ) : (
              <AllowanceCard data={s.card} who={s.user.id} carry={s.carry} onCarry={useAgain} carrying={carrying} />
            )}

            {['normal', 'low', 'usedup'].includes(s.card.state) && (
              <Link href="/try" className="press flex min-h-12 items-center justify-between gap-3 rounded-m bg-white px-4 text-body">
                <span>Sắp mua gì đó?</span>
                <span className="text-header-s font-semibold text-pinkdeep">Thử trước một khoản</span>
              </Link>
            )}

            {s.month && (
              <Section label="Tuần này" className="px-3">
                <div className="mb-2.5 flex items-baseline justify-between px-1">
                  <h2 className="text-header font-bold">Tuần này</h2>
                  <Link href="/calendar" className="flex min-h-6 items-center text-header-s font-semibold text-pinkdeep">Xem lịch tháng</Link>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {s.week.map((d) => (
                    <div key={d.date} className={`flex flex-col items-center gap-1 rounded-m py-2 ${d.today ? 'bg-brand text-white' : d.allowance != null ? 'bg-page' : 'text-[#6B6B6B]'}`}>
                      <span className="text-desc-xs font-medium">{d.label}</span>
                      <span className="text-header font-bold">{d.day}</span>
                      <span className="num text-desc-xs font-semibold">{d.allowance != null ? vndShort(d.allowance) : '·'}</span>
                    </div>
                  ))}
                </div>
              </Section>
            )}

            {s.month && (
              <Section label={`Tháng ${Number(s.todayDate.slice(5, 7))}`} className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between">
                  <h2 className="text-header font-bold">Tháng {Number(s.todayDate.slice(5, 7))}</h2>
                  <Link href="/settings" className="flex min-h-6 items-center text-header-s font-semibold text-pinkdeep">Cài đặt</Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col">
                    <span className="text-desc text-hint">Đã chi</span>
                    <span className="num text-header font-bold">{vnd(s.month.estimated > 0 ? round1000(s.month.spent) : s.month.spent)}</span>
                    <span className="num text-desc text-hint">trên ngân sách {vnd(s.month.budget)}</span>
                    {s.month.estimated > 0 && <span className="num text-desc text-hint">gồm {vnd(round1000(s.month.estimated))} tiền mặt ước lượng</span>}
                  </div>
                  <div className="flex flex-col">
                    <span className="text-desc text-hint">Để dành</span>
                    <span className="num text-header font-bold">{vnd(s.month.goal)}</span>
                    <span className="text-desc text-hint">giữ riêng từ đầu tháng</span>
                  </div>
                </div>
                {s.upcoming.map((b) => (
                  <div key={b.billId} className="flex items-center gap-2.5 rounded-s bg-page pl-3">
                    <span className="flex flex-1 flex-col py-2 text-body">{b.name}, ngày {b.dueDay}<span className="num text-desc text-hint">Đã giữ sẵn {vnd(b.amount)}</span></span>
                    <Link href={`/quick-add?bill=${b.billId}`} aria-label={`Đã trả ${b.name}`} className="flex min-h-11 items-center px-3 text-header-s font-semibold text-pinkdeep">Đã trả</Link>
                  </div>
                ))}
                {s.paidBills.map((b) => (
                  <div key={b.id} className="flex items-center gap-2.5 rounded-s bg-page pl-3">
                    <span className="flex flex-1 flex-col py-2 text-body">{b.name}, đã trả<span className="num text-desc text-hint">{vnd(b.amount)}, {timeVN(b.at).slice(6).replace('-', '/')}</span></span>
                    <button type="button" disabled={undoing} onClick={() => unlink(b)} aria-label={`Bỏ nối ${b.name}`} className="min-h-11 px-3 text-header-s font-semibold text-pinkdeep">Bỏ nối</button>
                  </div>
                ))}
              </Section>
            )}

            <Section label="Giao dịch gần đây" className="py-1.5">
              <h2 className="py-2 text-header font-bold">Giao dịch gần đây</h2>
              {s.recent.map((t) => (
                <div key={t.id} className="flex items-center gap-3 border-t border-line py-2.5">
                  <span className="flex h-9 w-9 items-center justify-center rounded-m bg-tonal text-header-s font-bold text-pinkdeep">{t.merchant.slice(0, 1)}</span>
                  <div className="flex flex-1 flex-col">
                    <span className="text-header-s font-semibold">{t.merchant}</span>
                    <span className="text-desc text-hint">{timeVN(t.at)}{t.undone ? ', đã hoàn tác' : t.counted ? '' : ', không tính là chi tiêu'}</span>
                  </div>
                  <span className="flex flex-col items-end">
                    <span className={`num text-header-s font-semibold ${t.undone ? 'text-hint line-through' : ''}`}>{t.type === 'topup' || t.type === 'refund' ? '+' : '−'}{vnd(t.amount)}</span>
                    {t.canUndo && <button type="button" disabled={undoing} onClick={() => undo([t.id])} aria-label={`Hoàn tác ${t.merchant}`} className="min-h-6 text-desc font-semibold text-pinkdeep underline underline-offset-4">Hoàn tác</button>}
                  </span>
                </div>
              ))}
            </Section>
          </>
        )}
      </div>
      {/* Over the page, so the card stays where it was. The same undo is in the list of recent spending. */}
      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-20 mx-auto max-w-[430px] px-4">
        {flash && (
          <div className="a-rise pointer-events-auto flex min-h-12 items-center justify-between gap-3 rounded-m bg-ink px-4 py-2 text-body text-white">
            <span className="num">{flash.text}</span>
            {flash.undo.length > 0 && <button type="button" disabled={undoing} onClick={() => undo(flash.undo)} className="min-h-9 shrink-0 text-header-s font-bold underline underline-offset-4">{undoing ? 'Đang hoàn tác...' : 'Hoàn tác'}</button>}
          </div>
        )}
      </div>
    </main>
  );
}

function CardPlaceholder() {
  return <div role="status" aria-label="Đang tải" className="h-[303px] rounded-l bg-white shadow-light" />;
}

/** What shows while the server is still asking the database. */
export function OverviewWaiting() {
  return (
    <main className="flex flex-col pb-24">
      <Header title="Quản lý chi tiêu" back={null} right={<PrototypeTag />} />
      <Tabs active="overview" />
      <div className="flex flex-col gap-3.5 p-4"><CardPlaceholder /></div>
    </main>
  );
}
