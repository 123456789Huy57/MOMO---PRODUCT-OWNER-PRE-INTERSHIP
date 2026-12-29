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
- **Kết quả.** Đọc đúng hoàn toàn 97 trên 100 câu tự soạn, so với 84 khi chỉ dùng rule. 6 câu có cụm từ nằm sẵn trong prompt, bỏ ra thì là 91/94 so với 84/94. Trên 60 câu khó hơn, rule đúng 13, Gemini chưa được chấm. Phần tính toán cộng thêm 12 ms vào lúc thanh toán (p95, 200 lần đo, ngày 18/11/2026, database chạy ngay trong tiến trình nên không có độ trễ mạng).
- **Chưa kiểm chứng.** Chưa có người dùng thật. Người dùng, giao dịch và câu thử đều là dữ liệu tự tạo.

**In English.** A product case for MoMo Talent 2026, done solo as Product Owner. It shows people how much they can still spend today. This repo holds the working prototype, 14 tested business rules, a 30-day simulation with three personas, and an AI note reader scored on 100 sentences (97 fully right, against 84 for rules alone; without the 6 sentences that share a phrase with the prompt, 91 against 84 of 94). On 60 harder sentences the rules got 13 right; Gemini has not been scored on them. All users, transactions and test sentences are synthetic.

## Nếu bạn chỉ có 5 phút

1. Mở prototype, bấm **Vì sao là con số này?** để xem từng khoản cộng, trừ.
2. Đọc [spec rút gọn](docs/spec.md): bốn luồng nối từ story, rule, tiêu chí chấp nhận tới tên test. Sau đó xem [14 business rule](docs/business-rules.md).
3. Đọc [vì sao MoMo nên làm và đo bằng gì](docs/why-momo.md), và [các quyết định sau bài nộp](docs/decisions.md).
4. Xem [`sim/out/summary.csv`](sim/out/summary.csv): ba persona sau 30 ngày. Khoa hết ngân sách từ ngày 22, còn BR14 gợi ý xem lại ngân sách từ ngày 11.
5. Xem [prompt gửi Gemini](lib/ai/gemini.ts) và [bước kiểm tra kết quả](lib/ai/parse.ts).

## Các lệnh kiểm chứng

| Lệnh | Kiểm tra điều gì |
|---|---|
| `npm test` | 256 test: công thức và 14 business rule, tháng 30 ngày trong báo cáo Part 2, phần đọc câu, và từng route API với Postgres chạy trong bộ nhớ (PGlite) |
| `npm run build && npm run e2e` | US01 đến US10, ghi nhanh bằng AI, đổi ngân sách, thử trước một khoản, mất mạng, hai người xem cùng lúc, axe trên 10 màn hình. 35 test trên trình duyệt |
| `npm run sim` | 3 persona trong 30 ngày, ghi ra `sim/out/simulation.csv` và `summary.csv` |
| `npm run bench` | Tính cho 420.000 người dùng, ghi ra `sim/out/bench-engine.json` |
| `npm run latency` | Thời gian của thẻ và của một lần thanh toán (cần chạy app trước), ghi ra `sim/out/latency.json` |
| `npm run eval:check` | Rule đọc câu không được kém ngưỡng trong `data/ai-eval/thresholds.json`, không gọi Gemini, không ghi file. CI chạy lệnh này |
| `npm run eval:hard -- --kept` | Rule trên 60 câu khó, không gọi Gemini. Mốc ngày 29/12/2026 là 13 câu đúng |
| `npm run eval:ai` | Chấm rule và Gemini trên bộ câu có đáp án, ghi ra `sim/out/ai-eval.json` và CSV từng câu |

## Cách dùng AI

**Trong sản phẩm.** Người dùng gõ "phở 50, gửi xe 5k, chợ 120 nghìn". Gemini tách thành từng khoản, người dùng sửa hoặc xóa rồi xác nhận thì mới ghi.

- `lib/ai/gemini.ts`: prompt và khuôn JSON bắt buộc, nhiệt độ 0, quá 5 giây thì bỏ.
- `lib/ai/rules.ts`: đọc bằng rule, không cần mạng. Dùng khi Gemini lỗi hoặc hết lượt gọi, và là mốc để so sánh.
- `lib/ai/limit.ts`: giới hạn số lần gọi Gemini cho mỗi người và cho cả ứng dụng. Hết lượt thì rule đọc thay.
- Ngưỡng chất lượng, đường lùi và cách tắt Gemini: [`docs/ai-quality.md`](docs/ai-quality.md).
- `lib/ai/parse.ts`: kiểm tra mọi kết quả trước khi hiện ra: số tiền hợp lệ, tối đa 10 khoản, cảnh báo khoản từ 5 triệu.
- AI không tính tiền tiêu hôm nay. Con số đó luôn do công thức trong `lib/engine` tính.
- Event `allowance_ai_confirmed` ghi số khoản người dùng phải sửa hoặc xóa, để biết AI đọc sai nhiều hay ít khi chạy thật.

**Khi làm prototype.** AI hỗ trợ viết code và rà soát giao diện. Code được kiểm bằng các số đã có trong spec: `tests/unit/part2.test.ts` yêu cầu engine ra đúng 30 con số của tháng mẫu trong báo cáo. Claude rà soát giao diện theo 10 heuristic của Nielsen, tìm ra 9 vấn đề, tất cả đã sửa ([ghi chép](docs/heuristic-review-ai.md)). Phần này không thay cho đánh giá của người thật.

## Chạy trên máy

Cần Node.js 20 trở lên.

```bash
npm install
cp .env.example .env.local   # điền GEMINI_API_KEY nếu muốn dùng Gemini, để trống thì đọc bằng rule
npm run dev                  # http://localhost:3000, database ở ./.pglite, tự tạo bảng lần đầu
```

Nút đồng hồ màu xám ở mép phải là công cụ demo: đổi persona (Trang, Khoa, Hạnh), sang ngày mới, nhảy tới 19:00 Chủ nhật hoặc đầu tháng sau, thanh toán thử, xem event, đặt lại dữ liệu. Mỗi trình duyệt có bộ dữ liệu riêng. Ngày demo bắt đầu là 11/11/2026 08:00 giờ Việt Nam.

## Màn hình

| Đường dẫn | Nội dung |
|---|---|
| `/` | Tổng quan với thẻ Tiền tiêu hôm nay, tuần, tháng, giao dịch |
| `/setup` | Thiết lập: ngân sách gợi ý, để dành, hóa đơn giữ tiền |
| `/explain` | Vì sao là con số này |
| `/pay` | Thanh toán giả lập và dòng "hôm nay còn tiêu được" (timeout 300 ms) |
| `/calendar` | Lịch tháng |
| `/quick-add` | Gõ nhanh bằng câu (AI) hoặc nhập số tiền, nối khoản trả với hóa đơn |
| `/try` | Thử trước một khoản, thêm sau khi nộp case |
| `/sunday` | Ước lượng Chủ nhật |
| `/settings` | Cài đặt, tắt tính năng |
| `/admin/funnel` | Bảng event của prototype |

## Tài liệu kèm theo

- `docs/spec.md`: bốn luồng từ story tới test, sơ đồ, bảng tra mã FR, NFR, US.
- `docs/why-momo.md`: so với tính năng MoMo đang có, lợi ích, chỉ số và giới hạn.
- `docs/decisions.md`: quyết định sau bài nộp, phương án bị loại, việc cố ý không làm.
- `docs/business-rules.md`: 14 business rule, nơi kiểm chứng, phần đổi ngày 29/12/2026.
- `docs/db.md`: các bảng, cách lưu dữ liệu của từng người xem, việc cần làm khi đổi bảng.
- `docs/ai-quality.md`: ngưỡng, đường lùi và giới hạn của phần đọc câu bằng AI.
- `docs/after-the-case.md`: những phần thêm sau khi nộp case và lý do.
- `docs/heuristic-review-ai.md`: 9 vấn đề giao diện và cách sửa.
- `docs/heuristic-evaluation.md`: phiếu đánh giá theo 10 nguyên tắc của Nielsen, in ra đưa người đánh giá.
- `data/ai-eval/`: bộ câu test có đáp án.

## Thêm sau khi nộp case

Ngày 25/12/2026, có AI hỗ trợ: màn hình Thử trước một khoản, giới hạn số lần gọi Gemini, ngưỡng chấm rule trong CI, hiệu ứng khi số tiền đổi. Các phần này không nằm trong phạm vi, RICE và ước lượng của case.

Từ 25 đến 29/12/2026, có AI hỗ trợ, phần sửa lỗi và vận hành:

- Bấm lại sau khi mất mạng không ghi khoản đó hai lần. Khoản tự ghi trong ngày hoàn tác được.
- Mỗi người xem có dữ liệu riêng, không thấy thao tác của người khác.
- Sang tháng mới, app mời dùng lại ngân sách tháng trước.
- Hai instance khởi động cùng lúc không còn làm một cái trả lỗi 500.
- Trang chủ có số tiền ngay trong HTML. LCP từ 1.860 ms xuống 624 ms trong phòng thử.

Ngày 29/12/2026, có AI hỗ trợ, phần sửa cách tính. Các thay đổi rule là đề xuất, chờ Huy xác nhận:

- **BR05.** Hóa đơn trả ngoài app rồi tự ghi bị trừ hai lần. Giờ khoản đó được nối với hóa đơn đang giữ, có nút Đã trả và Bỏ nối.
- **BR11.** Tiền mặt ước lượng tối Chủ nhật không được trừ thật, nên tiêu đúng số được cho vẫn vượt ngân sách. Giờ được trừ theo tuần. Kết quả mô phỏng của Hạnh vì vậy đổi, bản cũ ở `sim/out/truoc-29-12-2026/`.
- **BR02.** Tiền hoàn lớn chia cho các ngày còn lại, không dồn vào một ngày.
- **BR14 và Lịch** chỉ tính từ ngày thiết lập.
- Màn ghi nhanh nói rõ câu được gửi tới Google khi Gemini đang bật.

Sau khi deploy, người đang có ước lượng tuần sẽ thấy số của hôm nay và Lịch được tính lại.

Lý do, điều kiện đo và giới hạn: [`docs/after-the-case.md`](docs/after-the-case.md).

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
