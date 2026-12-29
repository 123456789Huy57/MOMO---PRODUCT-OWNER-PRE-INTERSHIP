# Tiền tiêu hôm nay

Tính năng đề xuất cho MoMo: mỗi ngày người dùng thấy một con số, là số tiền hôm nay còn được tiêu để cuối tháng không vượt ngân sách.

Bài làm cá nhân của Nguyễn Quang Huy ở vai trò Product Owner, theo đề MoMo Talent 2026, trong kỳ kiến tập tại UEL. Đây không phải sản phẩm của MoMo.

[Chạy thử prototype](https://momopo.vercel.app) | [Trang tóm tắt dự án](https://portfolio-nqh-alpha.vercel.app/tien-tieu-hom-nay)

| Số tiền hôm nay | Ghi nhanh bằng một câu | Sau khi thanh toán | Khi tiêu quá mức |
|---|---|---|---|
| <img src="docs/img/1-hom-nay.png" width="200" alt="Thẻ Tiền tiêu hôm nay hiện 90.000đ"> | <img src="docs/img/2-ghi-nhanh.png" width="200" alt="Câu phở 50, gửi xe 5k được tách thành hai khoản để người dùng kiểm tra"> | <img src="docs/img/3-sau-thanh-toan.png" width="200" alt="Màn hình thành công hiện hôm nay còn tiêu được 45.000đ"> | <img src="docs/img/4-tieu-qua-muc.png" width="200" alt="Thẻ báo đã dùng hết phần hôm nay và ngày mai còn khoảng 87.000đ"> |

## Tóm tắt

- **Vấn đề.** Theo đề bài, hơn 90% người dùng muốn quản lý chi tiêu nhưng chỉ 8% làm đều đặn. Các màn hình hiện có cho xem lại quá khứ, còn lúc mua hàng người dùng cần biết mình còn tiêu được bao nhiêu.
- **Quyết định.** Chấm sáu ý tưởng bằng RICE, chọn Tiền tiêu hôm nay (84 điểm, ý tưởng đứng sau được 75). Thứ hạng này chỉ giữ được khi độ chắc chắn từ 54% trở lên, nên việc đầu tiên trong kế hoạch là kiểm chứng giá trị với người dùng.
- **Prototype.** Ứng dụng Next.js chạy được, 14 business rule, AI đọc câu ghi chi tiêu.
- **Kết quả.** Đọc đúng hoàn toàn 97 trên 100 câu tự soạn, so với 84 khi chỉ dùng rule. Bỏ 6 câu trùng cụm từ với prompt thì là 91/94 so với 84/94. Trên 60 câu khó, rule đúng 13, Gemini chưa được chấm. Phần tính toán cộng thêm 12 ms vào lúc thanh toán (p95, 200 lần đo, ngày 18/11/2026, database chạy ngay trong tiến trình nên không có độ trễ mạng).
- **Chưa kiểm chứng.** Chưa có người dùng thật. Người dùng, giao dịch và câu thử đều là dữ liệu tự tạo.

**In English.** A product case for MoMo Talent 2026, done solo as Product Owner. It shows people how much they can still spend today. This repo holds the working prototype, 14 tested business rules, a 30-day simulation with three personas, and an AI note reader scored on 100 sentences (97 fully right, against 84 for rules alone; 91 against 84 of 94 without the 6 that share a phrase with the prompt). All users, transactions and test sentences are synthetic.

## Nếu bạn chỉ có 5 phút

1. Mở prototype, bấm **Vì sao là con số này?** để xem từng khoản cộng, trừ.
2. Đọc [spec rút gọn](docs/spec.md): bốn luồng nối từ story, rule, tiêu chí chấp nhận tới tên test.
3. Đọc [vì sao MoMo nên làm và đo bằng gì](docs/why-momo.md), rồi [quyết định sau bài nộp](docs/decisions.md).
4. Xem [`sim/out/summary.csv`](sim/out/summary.csv): ba persona sau 30 ngày. Khoa hết ngân sách từ ngày 22, còn BR14 gợi ý xem lại ngân sách từ ngày 11.

## Các lệnh kiểm chứng

| Lệnh | Kiểm tra điều gì |
|---|---|
| `npm test` | 275 test: công thức và 14 business rule, tháng 30 ngày trong báo cáo Part 2, phần đọc câu, và từng route API với Postgres chạy trong bộ nhớ (PGlite) |
| `npm run build && npm run e2e` | US01 đến US10, ghi nhanh bằng AI, đổi ngân sách, thử trước một khoản, mất mạng, hai người xem cùng lúc, axe trên 10 màn hình. 38 test trên trình duyệt |
| `npm run sim` | 3 persona trong 30 ngày, ghi ra `sim/out/simulation.csv` và `summary.csv` |
| `npm run bench` | Tính cho 420.000 người dùng, ghi ra `sim/out/bench-engine.json` |
| `npm run latency` | Thời gian của thẻ và của một lần thanh toán (cần chạy app trước), ghi ra `sim/out/latency.json` |
| `npm run eval:check` | Rule đọc câu không được kém ngưỡng trong `data/ai-eval/thresholds.json`, không gọi Gemini, không ghi file. CI chạy lệnh này |
| `npm run eval:hard -- --kept` | Rule trên 60 câu khó, không gọi Gemini. Mốc ngày 29/12/2026 là 13 câu đúng |
| `npm run eval:ai` | Chấm rule và Gemini trên bộ câu có đáp án, ghi ra `sim/out/ai-eval.json` và CSV từng câu |

## Cách dùng AI

**Trong sản phẩm.** Người dùng gõ "phở 50, gửi xe 5k, chợ 120 nghìn". Gemini tách thành từng khoản, người dùng sửa hoặc xóa rồi xác nhận thì mới ghi.

- [`lib/ai/gemini.ts`](lib/ai/gemini.ts): prompt và khuôn JSON bắt buộc, quá 5 giây thì bỏ. Khi Gemini lỗi hoặc hết lượt gọi thì `lib/ai/rules.ts` đọc thay.
- `lib/ai/parse.ts` kiểm tra mọi kết quả trước khi hiện ra. Màn ghi nhanh báo trước rằng câu được gửi tới Google.
- AI không tính tiền tiêu hôm nay. Con số đó luôn do công thức trong `lib/engine` tính.
- Ngưỡng chất lượng, giới hạn số lần gọi và cách tắt Gemini: [`docs/ai-quality.md`](docs/ai-quality.md).

**Khi làm prototype.** AI hỗ trợ viết code và rà soát giao diện. Code được kiểm bằng các số đã có trong spec: `tests/unit/part2.test.ts` yêu cầu engine ra đúng 30 con số của tháng mẫu trong báo cáo. Claude rà soát giao diện theo 10 heuristic của Nielsen, tìm ra 9 vấn đề, tất cả đã sửa ([ghi chép](docs/heuristic-review-ai.md)).

## Chạy trên máy

Cần Node.js 20 trở lên.

```bash
npm install
cp .env.example .env.local   # điền GEMINI_API_KEY nếu muốn dùng Gemini, để trống thì đọc bằng rule
npm run dev                  # http://localhost:3000, database ở ./.pglite, tự tạo bảng lần đầu
```

Nút đồng hồ màu xám ở mép phải là công cụ demo: đổi persona (Trang, Khoa, Hạnh), sang ngày mới, nhảy tới 19:00 Chủ nhật hoặc đầu tháng sau, thanh toán thử, xem event, đặt lại dữ liệu. Mỗi trình duyệt có bộ dữ liệu riêng. Ngày demo bắt đầu là 11/11/2026 08:00 giờ Việt Nam.

## Tài liệu kèm theo

- [`docs/business-rules.md`](docs/business-rules.md): 14 business rule, nơi kiểm chứng, ví dụ tính tay cả tháng.
- [`docs/db.md`](docs/db.md): các bảng và việc cần làm khi đổi bảng.
- [`docs/after-the-case.md`](docs/after-the-case.md): những phần thêm sau khi nộp, số đo và giới hạn.
- [`docs/heuristic-evaluation.md`](docs/heuristic-evaluation.md): phiếu đánh giá theo 10 nguyên tắc của Nielsen, in ra đưa người đánh giá.

## Thêm sau khi nộp case

Từ 25 đến 29/12/2026, có AI hỗ trợ. Không nằm trong phạm vi, RICE và ước lượng của case. Bảng trước và sau: [`docs/after-the-case.md`](docs/after-the-case.md).

- **Cách tính.** Hóa đơn trả ngoài app không còn bị trừ hai lần (BR05). Tiền mặt ước lượng được trừ thật theo tuần (BR11). Tiền hoàn lớn chia cho các ngày còn lại (BR02). BR14 và Lịch chỉ tính từ ngày thiết lập. Người đang có ước lượng tuần sẽ thấy số đổi sau khi deploy. Mô phỏng của bản cũ ở `sim/out/truoc-29-12-2026/`.
- **Sửa lỗi.** Bấm lại sau khi mất mạng không ghi hai lần. Khoản tự ghi trong ngày hoàn tác được. Mỗi người xem có dữ liệu riêng. Sang tháng mới, app mời dùng lại ngân sách tháng trước.
- **Thêm mới.** Màn hình Thử trước một khoản, giới hạn số lần gọi Gemini, ngưỡng chấm rule trong CI.

## Chạy bộ đánh giá AI

1. Vào https://aistudio.google.com, đăng nhập, chọn **Get API key**, tạo khóa.
2. Dán vào `.env.local`: `GEMINI_API_KEY=...`. Nếu AI Studio không có model `gemini-3.1-flash-lite`, đổi `GEMINI_MODEL` sang tên Flash-Lite đang có.
3. (Nên làm) Nhờ vài người gõ câu ghi chi tiêu theo thói quen, thêm vào `data/ai-eval/real.json` kèm số tiền đúng.
4. `npm run eval:ai`. 100 câu mất khoảng 8 phút vì mỗi lần gọi cách nhau 4,5 giây để nằm trong hạn mức miễn phí.

Gói miễn phí của Gemini cho phép Google dùng nội dung gửi lên để cải thiện sản phẩm. Chỉ gửi câu test, không gửi dữ liệu cá nhân thật.

## Deploy (Vercel + Neon)

1. Đẩy thư mục này lên một repo GitHub (không đẩy `.env.local`).
2. Vào https://neon.tech, tạo project, sao chép chuỗi kết nối (bắt đầu bằng `postgresql://`).
3. Vào https://vercel.com, **Add New → Project**, chọn repo, rồi thêm Environment Variables:
   - `DATABASE_URL`: chuỗi Neon.
   - `GEMINI_API_KEY`, `GEMINI_MODEL`: như trên.
   - `AI_LIMIT_*`: không bắt buộc, xem `.env.example`. Đặt `AI_LIMIT_APP_DAY=0` để tắt Gemini.
   - `CRON_SECRET`: một chuỗi ngẫu nhiên, bắt buộc trên production. Thiếu thì địa chỉ này trả 401. Vercel Cron gọi `/api/jobs/recompute` lúc 17:00 UTC (00:00 giờ Việt Nam).
   - `DEMO_TOOLS`: để trống khi demo cho thầy hoặc mentor, đặt `off` để ẩn chức năng này. Thao tác của mỗi người chỉ đổi dữ liệu của chính họ.
   - `DEMO_NEW_SETS_PER_DAY`: không bắt buộc, số bộ dữ liệu thử mỗi địa chỉ IP được mở trong một ngày, mặc định 100.
4. Bấm Deploy. Database trống thì bảng tự tạo ở lần truy cập đầu. Database đã có bảng thì app không gửi câu đổi bảng nào.
