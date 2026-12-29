'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import BillPick, { chooseBill, type BillAnswer } from '@/components/BillPick';
import { CloseIcon, ErrorNote, PrimaryButton, Sheet, Unsure, arrows, useClosing } from '@/components/ui';
import { api } from '@/lib/client';
import { isPartial, vnd, vnDate, type PlannedBill } from '@/lib/engine';
import { setFlash } from '@/lib/flash';
import { useIntent } from '@/lib/intent';
import { CATEGORIES, CATEGORY_LABEL, type Category, type ParsedItem, type ParseResult } from '@/lib/ai/types';

type Bill = PlannedBill & { found: { id: string; merchant: string; amount: number; at: string }[] };
interface State { card: { remaining: number; cover: number; state: string }; upcoming: Bill[]; ai: boolean; recent: { id: string; merchant: string; amount: number; type: string; at: string; counted: boolean }[] }
type Row = ParsedItem & { key: number; edited: boolean; bill: BillAnswer };
type Sent = Pick<ParsedItem, 'label' | 'amount' | 'method'> & { category?: Category; billId?: string; paidInFull?: boolean };
type Body = { items: Sent[]; flow?: 'sentence'; source?: string; proposed?: number; edited?: number; removed?: number } | { amount: number; method: 'cash' | 'bank'; billId?: string; paidInFull?: boolean };
const settle = (linked: boolean, bill: PlannedBill | null) => (linked && bill ? { billId: bill.billId, paidInFull: true } : {});
const METHOD = { cash: 'Tiền mặt', bank: 'Ngân hàng' };

/**
 * S6: add off-MoMo spending (FR11), mark a transfer as not spending (FR12).
 * BR05: an item that looks like a kept bill can be saved as that bill. "Đã trả" on the home screen opens it with ?bill=.
 * Phase 2: type a sentence, AI proposes the items, nothing is saved until the user confirms.
 */
export default function QuickAdd() {
  const router = useRouter();
  const { closing, close } = useClosing(() => router.push('/'));
  const [s, setS] = useState<State | null>(null);
  const [tab, setTab] = useState<'sentence' | 'amount'>('sentence');
  const [readErr, setReadErr] = useState('');
  const [reading, setReading] = useState(false);
  const { pending: unsure, busy, err, setErr, send, again } = useIntent<Body, { ids: string[]; total: number; inReserve?: boolean }>('/api/transactions/quick-add', (r) => {
    setFlash({ text: `Đã thêm ${r.ids.length} khoản, ${vnd(r.total)}${r.inReserve ? '. Đã nằm trong phần dự phòng tuần này' : ''}`, undo: r.ids });
    close();
  });
  useEffect(() => { api<State>('/api/state').then(setS).catch(() => {}); }, []); // only a preview: the form works without it

  // Sentence flow
  const [text, setText] = useState('');
  const [result, setResult] = useState<ParseResult | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [removed, setRemoved] = useState(0);
  async function read() {
    setReading(true); setReadErr('');
    try {
      const r = await api<ParseResult>('/api/ai/parse', { method: 'POST', json: { text } });
      setResult(r); setRemoved(0);
      setRows(r.items.map((it, i) => ({ ...it, key: i, edited: false, bill: {} })));
    } catch (e) { setReadErr((e as Error).message); }
    setReading(false);
  }
  function edit(key: number, patch: Partial<ParsedItem>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch, edited: true } : r)));
  }
  const answer = (key: number, bill: BillAnswer) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, bill } : r)));
  function remove(key: number) { setRows((rs) => rs.filter((r) => r.key !== key)); setRemoved((n) => n + 1); }
  const confirm = () => send({
    flow: 'sentence', source: result?.source, proposed: result?.items.length, removed,
    edited: rows.filter((r) => r.edited).length,
    items: rows.map(({ label, amount, category, method }, i) => ({ label, amount, category, method, ...settle(choices[i].linked, choices[i].bill) })),
  });

  // Amount flow (unchanged from phase 1)
  const [amount, setAmount] = useState(30_000);
  const [method, setMethod] = useState<'cash' | 'bank'>('cash');
  const [said, setSaid] = useState<BillAnswer>({});

  // "Đã trả" on the home screen: one known bill, its amount filled in
  const [want, setWant] = useState<string | null>(null);
  useEffect(() => { setWant(new URLSearchParams(window.location.search).get('bill')); }, []);
  const known = (want && s?.upcoming.find((b) => b.billId === want)) || undefined;
  const filled = known?.amount;
  useEffect(() => { if (filled) { setTab('amount'); setAmount(filled); setMethod('bank'); } }, [filled]);
  const [linking, setLinking] = useState(false);
  async function useSaved(id: string, bill: Bill) {
    setLinking(true); setErr('');
    try {
      await api(`/api/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', json: { billId: bill.billId, paidInFull: true } });
      setFlash({ text: `Đã nối khoản đó với ${bill.name}`, undo: [] }); close();
    } catch (e) { setErr((e as Error).message); setLinking(false); }
  }

  // Each bill can be offered to one item only.
  const free = [...(s?.upcoming ?? [])];
  const choices = rows.map((r) => {
    const c = chooseBill(r.label, r.amount, free, r.bill);
    if (c.bill) free.splice(free.findIndex((b) => b.billId === c.bill!.billId), 1);
    return c;
  });
  const one = chooseBill('', amount, s?.upcoming ?? [], said, known);

  const transfers = s?.recent.filter((t) => t.type === 'transfer_out') ?? [];
  async function mark(id: string, counted: boolean) {
    setErr('');
    try { await api(`/api/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', json: { notSpending: counted } }); setS(await api<State>('/api/state')); }
    catch (e) { setErr((e as Error).message); }
  }
  const total = tab === 'sentence' ? rows.reduce((t, r) => t + r.amount, 0) : amount;
  const pending = tab === 'sentence' ? rows.reduce((t, r, i) => t + (choices[i].linked ? 0 : r.amount), 0) : one.linked ? 0 : amount; // a kept bill does not touch today
  const waiting = tab === 'sentence' ? choices.some((c) => c.asking) : one.asking; // a bill question is still open
  const extra = Math.max(0, pending - (s?.card.cover ?? 0)); // BR11: the weekly estimate already holds the rest

  return (
    <Sheet label="Thêm khoản tiêu ngoài MoMo" onClose={close} closing={closing}>
      <div className="flex items-center justify-between">
        <h1 className="font-display text-header-m">{known ? `Đã trả ${known.name}` : 'Thêm khoản tiêu ngoài MoMo'}</h1>
        <button type="button" aria-label="Đóng" onClick={close} className="flex h-11 w-11 items-center justify-center"><CloseIcon /></button>
      </div>

      {unsure ? (
        <Unsure busy={busy} onCheck={again} lines={'items' in unsure.body ? unsure.body.items.map((i) => ({ name: i.label, amount: vnd(i.amount) })) : [{ name: METHOD[unsure.body.method], amount: vnd(unsure.body.amount) }]} />
      ) : (<>
      {known && known.found.length > 0 && (
        <section aria-label="Khoản đã ghi" className="flex flex-col gap-2 rounded-m bg-tonal p-3.5">
          <h2 className="text-header-s font-semibold">Bạn đã ghi khoản này rồi?</h2>
          {known.found.map((f) => (
            <div key={f.id} className="flex items-center justify-between gap-3">
              <span className="num text-body">{f.merchant}, {vnd(f.amount)}, ngày {Number(vnDate(f.at).slice(8))}/{Number(vnDate(f.at).slice(5, 7))}</span>
              <button type="button" disabled={linking} onClick={() => useSaved(f.id, known)} aria-label={`${isPartial(f.amount, known) ? 'Đã trả đủ' : 'Dùng khoản này'}: ${f.merchant}, ${vnd(f.amount)}`}
                className="press min-h-11 shrink-0 rounded-s border border-primary bg-white px-3 text-header-s font-semibold text-pinkdeep disabled:opacity-60">{isPartial(f.amount, known) ? 'Đã trả đủ' : 'Dùng khoản này'}</button>
            </div>
          ))}
          <p className="text-desc text-ink2">Khi nối, số của các ngày sau khoản đó được tính lại vì trước đó đã bị trừ hai lần. Chưa ghi thì nhập bên dưới.</p>
        </section>
      )}

      {!known && <div role="tablist" aria-label="Cách nhập" onKeyDown={arrows(['sentence', 'amount'] as const, tab, setTab)} className="relative flex rounded-m bg-page p-1">
        <span aria-hidden="true" className="slide absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-s bg-white shadow-light" style={{ transform: `translateX(${tab === 'sentence' ? 0 : 100}%)` }} />
        {([['sentence', 'Gõ nhanh'], ['amount', 'Nhập số tiền']] as const).map(([k, l]) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => { setTab(k); setErr(''); setReadErr(''); }}
            className={`relative h-9 flex-1 rounded-s text-header-s font-semibold ${tab === k ? 'text-pinkdeep' : 'text-hint'}`}>{l}</button>
        ))}
      </div>}

      {tab === 'sentence' ? (
        <>
          <label className="flex flex-col gap-2 text-desc text-hint">Gõ như ghi chú, nhiều khoản cùng lúc
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} maxLength={500}
              placeholder="phở 50, gửi xe 5k, chợ 120 nghìn"
              className="resize-none rounded-m border border-line2 p-3 text-body text-ink focus:border-primary focus:outline-none" />
          </label>
          {/* Until the server has said that Gemini is off, assume the sentence leaves the app. */}
          <p className="text-desc text-hint">{s?.ai === false
            ? 'Câu này được đọc theo từ khóa ngay trong ứng dụng, không gửi cho bên khác.'
            : 'Khi bấm Đọc giúp tôi, câu này được gửi tới Google (Gemini) để tách khoản. Đừng ghi tên người, số thẻ hay số điện thoại. Không muốn gửi thì dùng Nhập số tiền.'}</p>
          {!result && (
            <button type="button" onClick={read} disabled={reading || !text.trim()}
              className="h-12 rounded-m border border-primary font-semibold text-pinkdeep disabled:opacity-40">
              {reading ? 'Đang đọc...' : 'Đọc giúp tôi'}
            </button>
          )}
          {result && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-header-s font-semibold">Kiểm tra trước khi thêm</span>
                <span className={`rounded-full px-2 py-0.5 text-desc-xs font-semibold ${result.source === 'gemini' ? 'bg-tonal text-pinkdeep' : 'bg-page text-hint'}`}>
                  {result.source === 'gemini' ? 'AI đề xuất' : 'Đọc nhanh, hãy kiểm tra kỹ'}
                </span>
              </div>
              {result.fallbackReason?.startsWith('limit_') && <p className="text-body text-ink2">Lượt đọc bằng AI tạm hết nên câu này được đọc nhanh theo từ khóa. Số tiền viết bằng chữ có thể bị bỏ sót.</p>}
              {rows.length === 0 && <p className="text-body text-hint">Không tìm thấy khoản chi nào. Hãy ghi kèm số tiền, ví dụ "phở 50".</p>}
              {rows.map((r, i) => (
                <div key={r.key} style={{ animationDelay: `${Math.min(r.key, 5) * 40}ms` }} className="a-rise flex flex-col gap-1 rounded-m border border-line p-3">
                  <div className="flex items-center gap-2">
                    <input aria-label="Tên khoản chi" value={r.label} onChange={(e) => edit(r.key, { label: e.target.value })}
                      className="min-w-0 flex-1 border-b border-dashed border-line2 bg-transparent text-header-s font-semibold focus:border-primary focus:outline-none" />
                    <input aria-label="Số tiền" inputMode="numeric" value={vnd(r.amount)}
                      onChange={(e) => edit(r.key, { amount: Number(e.target.value.replace(/\D/g, '')) || 0 })}
                      className="num w-28 border-b border-dashed border-line2 bg-transparent text-right text-header-s font-semibold focus:border-primary focus:outline-none" />
                    <button type="button" aria-label={`Bỏ ${r.label}`} onClick={() => remove(r.key)} className="flex h-8 w-8 items-center justify-center text-hint"><CloseIcon size={14} /></button>
                  </div>
                  <div className="flex gap-2 text-desc text-hint">
                    <select aria-label="Nhóm" value={r.category} onChange={(e) => edit(r.key, { category: e.target.value as Category })} className="bg-transparent">
                      {CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}
                    </select>
                    <span aria-hidden="true">·</span>
                    <select aria-label="Trả bằng" value={r.method} onChange={(e) => edit(r.key, { method: e.target.value as 'cash' | 'bank' })} className="bg-transparent">
                      <option value="cash">Tiền mặt</option><option value="bank">Ngân hàng</option>
                    </select>
                  </div>
                  <BillPick choice={choices[i]} amount={r.amount} onChange={(a) => answer(r.key, a)} />
                </div>
              ))}
              {result.warnings.map((w) => <p key={w} className="text-desc text-pinkdeep">{w}</p>)}
              <button type="button" onClick={() => { setResult(null); setRows([]); }} className="self-start text-desc font-semibold text-pinkdeep underline">Gõ lại</button>
            </div>
          )}
        </>
      ) : (
        <>
          <label className="flex flex-col gap-1 text-desc text-hint">Số tiền
            <input inputMode="numeric" value={vnd(amount)} onChange={(e) => setAmount(Number(e.target.value.replace(/\D/g, '')) || 0)}
              className="num border-b border-primary bg-transparent py-1 font-display text-headline-l text-ink focus:outline-none" />
          </label>
          {!known && <div className="flex flex-wrap gap-2">
            {[20_000, 30_000, 50_000, 100_000].map((v) => (
              <button key={v} type="button" onClick={() => setAmount(v)} className="h-9 rounded-full border border-line2 px-3 text-header-s font-semibold">{vnd(v)}</button>
            ))}
          </div>}
          <BillPick choice={one} amount={amount} onChange={setSaid} fixed={!!known} />
          <fieldset className="flex flex-col gap-2">
            <legend className="pb-2 text-desc text-hint">Trả bằng</legend>
            <div className="flex gap-2">
              {(['cash', 'bank'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={method === m} onClick={() => setMethod(m)}
                  className={`h-11 flex-1 rounded-s border text-header-s font-semibold ${method === m ? 'border-primary bg-selected text-pinkdeep' : 'border-line2'}`}>
                  {m === 'cash' ? 'Tiền mặt' : 'Ngân hàng'}
                </button>
              ))}
            </div>
          </fieldset>
        </>
      )}

      {(err || readErr) && <ErrorNote message={err || readErr} />}
      {/* Stays in sight while a long list scrolls behind it. */}
      {(tab === 'amount' || (result && rows.length > 0)) && (
        <div className="sticky -bottom-6 -mx-4 flex flex-col gap-2 border-t border-line bg-white px-4 pb-4 pt-3">
          {s && !['notsetup', 'exhausted'].includes(s.card.state) && pending > 0 && !waiting && (
            extra === 0 ? <p className="num text-body text-ink2">Khoản này đã nằm trong phần tiền mặt dự phòng của tuần, nên hôm nay bạn vẫn còn <strong>{vnd(Math.max(0, s.card.remaining))}</strong>.</p>
              : s.card.remaining - extra >= 0
                ? <p className="num text-body text-ink2">Sau khi thêm, hôm nay bạn còn tiêu được <strong>{vnd(s.card.remaining - extra)}</strong></p>
                : <p className="num text-body text-ink2">Sau khi thêm, bạn tiêu quá phần hôm nay <strong>{vnd(extra - Math.max(0, s.card.remaining))}</strong>. Phần này sẽ được chia đều cho các ngày còn lại.</p>
          )}
          {tab === 'amount' && <PrimaryButton net onClick={() => send(one.bill ? { items: [{ label: one.bill.name, amount, method, ...settle(one.linked, one.bill) }] } : { amount, method })} disabled={busy || amount <= 0 || waiting}>{busy ? 'Đang thêm...' : known && one.linked ? `Ghi đã trả ${vnd(amount)}` : 'Thêm khoản tiêu'}</PrimaryButton>}
          {tab === 'sentence' && result && rows.length > 0 && (
            <PrimaryButton net onClick={confirm} disabled={busy || rows.some((r) => r.amount <= 0) || waiting}>
              {busy ? 'Đang thêm...' : `Thêm ${rows.length} khoản, ${vnd(total)}`}
            </PrimaryButton>
          )}
        </div>
      )}

      {!known && transfers.length > 0 && (
        <div className="flex flex-col gap-2 border-t border-line pt-3">
          <span className="text-header-s font-semibold">Khoản chuyển này có phải chi tiêu không?</span>
          {transfers.map((t) => (
            <div key={t.id} className="flex items-center gap-3">
              <span className="flex flex-1 flex-col">
                <span className="text-header-s font-semibold">{t.merchant}</span>
                <span className="num text-desc text-hint">{vnd(t.amount)}</span>
              </span>
              <button type="button" aria-pressed={!t.counted} onClick={() => mark(t.id, t.counted)}
                className={`h-9 rounded-s border border-primary px-3 text-header-s font-semibold ${t.counted ? 'bg-white text-pinkdeep' : 'bg-solid text-white'}`}>
                {t.counted ? 'Không phải chi tiêu' : 'Đã bỏ khỏi chi tiêu'}
              </button>
            </div>
          ))}
        </div>
      )}
      </>)}
    </Sheet>
  );
}
