'use client';
import { useEffect, useState } from 'react';
import { ErrorNote, Header, Section, Spinner } from '@/components/ui';
import { api, track } from '@/lib/client';
import { vnd, type DayResult } from '@/lib/engine';

type Explain = DayResult & {
  viaMomo: number; added: number;
  upcoming: { name: string; dueDay: number; amount: number }[];
  estimate: { range: string; weekly: number; answeredOn: string } | null;
};

function reserveNote({ estimate: e, E }: Explain) {
  if (!e) return 'Bạn chưa ước lượng lần nào';
  const from = `Từ câu trả lời ngày ${e.answeredOn.slice(8)}/${e.answeredOn.slice(5, 7)}: khoảng ${vnd(e.weekly)} một tuần`;
  if (e.weekly === 0) return `Ngày ${e.answeredOn.slice(8)}/${e.answeredOn.slice(5, 7)} bạn trả lời gần như không có`;
  return E === 0 ? `${from}. Tuần này bạn tự ghi đã đủ mức đó nên không giữ thêm` : from;
}

/** S4: every term of the formula and how much of the spending MoMo can see (FR10, US07). */
export default function ExplainPage() {
  const [x, setX] = useState<Explain | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => {
    api<Explain>('/api/allowance/explain').then((r) => {
      setX(r);
      const total = r.viaMomo + r.added;
      track('allowance_explain_opened', { coverage_share: total > 0 ? Math.round((r.viaMomo / total) * 100) / 100 : null });
    }).catch((e) => setErr(e.message));
  }, []);
  const month = x ? Number(x.date.slice(5, 7)) : 0;
  const rows = x ? [
    { op: '', label: `Ngân sách tháng ${month}`, note: 'Bạn đặt khi thiết lập', amt: vnd(x.B) },
    { op: '−', label: 'Để dành trước', note: 'Giữ riêng từ ngày 1', amt: vnd(x.G) },
    { op: '−', label: 'Đã chi đến hết hôm qua', note: `Qua MoMo ${vnd(x.viaMomo)}, bạn tự ghi ${vnd(x.added)}${x.estimated > 0 ? `, tiền mặt ước lượng chưa ghi ${vnd(x.estimated)}` : ''}`, amt: vnd(x.S) },
    { op: '−', label: 'Hóa đơn sắp tới', note: x.upcoming.length ? x.upcoming.map((b) => `${b.name} ngày ${b.dueDay}`).join(', ') : 'Không còn hóa đơn trong tháng', amt: vnd(x.R) },
    ...(x.refunded > 0 ? [{ op: '+', label: 'Tiền hoàn nhận hôm nay', note: 'Phần nhiều hơn số đã tiêu hôm nay, chia cho các ngày còn lại', amt: vnd(x.refunded) }] : []),
    { op: '÷', label: 'Số ngày còn lại', note: 'Tính cả hôm nay', amt: `${x.D} ngày` },
    { op: '−', label: 'Dự phòng chi ngoài MoMo', note: reserveNote(x), amt: `${vnd(x.E)}/ngày` },
  ] : [];

  return (
    <main className="flex flex-col pb-24">
      <Header title="Vì sao là con số này?" back="/" />
      {!x && !err && <Spinner />}
      {err && <div className="p-4"><ErrorNote message={err} /></div>}
      {x && x.state === 'notsetup' && <p className="p-4 text-body">Bạn chưa thiết lập tiền tiêu hôm nay cho tháng này.</p>}
      {x && x.state !== 'notsetup' && (
        <div className="flex flex-col gap-3 px-4 pt-2">
          <p className="text-body">Mỗi sáng, MoMo lấy phần ngân sách còn lại sau khi giữ riêng tiền để dành và hóa đơn sắp tới, rồi chia đều cho số ngày còn lại trong tháng. Số này tính theo ngân sách bạn đặt, không phải số dư ví.</p>
          <Section label="Cách tính sáng nay" className="py-1.5">
            {rows.map((r) => (
              <div key={r.label} className="grid grid-cols-[20px_1fr_auto] items-center gap-x-2 border-b border-line py-2.5">
                <span className="text-center text-header font-bold text-pinkdeep">{r.op}</span>
                <span className="flex flex-col">
                  <span className="text-header-s font-semibold">{r.label}</span>
                  <span className="num text-desc text-hint">{r.note}</span>
                </span>
                <span className="num text-header-s font-semibold">{r.amt}</span>
              </div>
            ))}
            <div className="flex items-baseline justify-between pt-3">
              <span className="text-header-s font-semibold">{x.refunded > 0 ? 'Tiền tiêu hôm nay' : 'Tiền tiêu sáng nay'}</span>
              <span className="num font-display text-headline text-brand">{vnd(x.allowance)}</span>
            </div>
            <p className="num pb-2 text-desc text-hint">
              {x.left > 0 && x.allowance === 0 ? `${vnd(x.left)} còn lại chỉ đủ cho tiền mặt bạn đã ước lượng, nên không có số tiền mỗi ngày.` : x.left > 0 ? `${vnd(x.left)} chia ${x.D} ngày${x.E ? `, trừ ${vnd(x.E)} dự phòng` : ''}, làm tròn xuống đến nghìn đồng.` : 'Phần ngân sách còn lại đã hết, nên không có số tiền mỗi ngày.'}
            </p>
          </Section>
          {(x.estimated > 0 || x.E > 0) && <p className="rounded-m bg-white p-4 text-body">Tiền mặt bạn ước lượng mỗi tuần được trừ dần vào ngân sách. Khoản bạn tự ghi nằm trong phần đó, vượt mới trừ thêm.</p>}
          <Section label="Không tính vào chi tiêu" className="flex flex-col gap-2">
            <h2 className="text-header font-bold">Không tính vào chi tiêu</h2>
            <ul className="flex list-disc flex-col gap-1 pl-5 text-body">
              <li>Nạp, rút tiền và chuyển giữa các tài khoản của bạn</li>
              <li>Hạn mức Ví Trả Sau. Khoản đã trả bằng Ví Trả Sau vẫn tính là chi tiêu</li>
              <li>Khoản chuyển bạn đánh dấu &quot;không phải chi tiêu&quot;</li>
            </ul>
          </Section>
          <p className="rounded-m bg-tonal p-3.5 text-body text-ink2">Tiền mặt và chuyển khoản ngân hàng MoMo không thấy được. Bạn thêm nhanh từng khoản, hoặc trả lời ước lượng mỗi Chủ nhật để con số sát hơn.</p>
        </div>
      )}
    </main>
  );
}
