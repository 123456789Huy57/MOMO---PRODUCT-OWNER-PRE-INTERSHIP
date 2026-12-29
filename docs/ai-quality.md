# Ngưỡng chất lượng và đường lùi của phần đọc câu bằng AI

Viết ngày 25/12/2026, sau khi nộp case, có AI hỗ trợ. Các số đo lấy từ lần chấm ngày 18/11/2026 (`sim/out/ai-eval.json`), nên ngưỡng được đặt sau khi đã biết kết quả. Bộ 100 câu là câu tự soạn, chưa phải câu của người dùng thật.

## Ngưỡng

Số cụ thể nằm trong `data/ai-eval/thresholds.json`. Lệnh kiểm tra là `npm run eval:check`, chạy trong CI ở mỗi lần push.

| Phần | Chỉ số | Đo được | Ngưỡng | Vì sao |
|---|---|---|---|---|
| Rule | Câu đọc đúng hoàn toàn | 84% | từ 84% | Rule cho kết quả giống nhau ở mọi lần chạy, nên tụt một câu là do code vừa đổi |
| Rule | Khoản tìm được trên tổng số khoản | 89% | từ 89% | Như trên |
| Rule | Khoản đúng trên số khoản đưa ra | 92,9% | từ 92,5% | Đưa ra số tiền sai khó phát hiện hơn là bỏ sót |
| Rule | Khoản đưa ra thừa hoặc sai | 8 | tối đa 8 | Như trên |
| Rule | 10 nhóm câu cơ bản (ví dụ "phở 50", "2 ly 70k", không dấu) | đúng hết | phải đúng hết | Đây là cách ghi thường gặp nhất, sai ở đây thì đường lùi không dùng được |
| Rule và Gemini | Câu đọc đúng hoàn toàn | 97% | từ 95% | Kết quả Gemini có thể đổi giữa các lần gọi, nên chừa 2 câu |
| Rule và Gemini | Khoản đúng trên số khoản đưa ra | 98,3% | từ 97% | Như trên |

CI không có khóa Gemini. Phần rule được chấm lại thật ở mỗi lần push. Phần có Gemini chỉ được đối chiếu với **kết quả đã lưu của lần chấm gần nhất**, nên CI không phát hiện được việc Gemini kém đi. Khi đổi prompt, đổi model hoặc sửa `lib/ai/parse.ts`, cần chấm lại 100 câu qua Gemini rồi mới đưa lên.

Prompt được khóa bằng mã băm trong `data/ai-eval/prompt.json`. Sửa prompt mà chưa chấm lại thì `npm run eval:check` báo lỗi. Mã băm không bao gồm model và `parse.ts`, hai phần này vẫn phải tự nhớ.

## 6 câu trùng cụm từ với prompt

Kiểm lại ngày 29/12/2026. Prompt có ví dụ cho số viết bằng chữ và khoản được trả lại. Có 14 câu Gemini đọc đúng mà rule sai, trong đó 6 câu dùng đúng cụm có trong prompt: "nửa triệu" (s037), "năm chục" (s038), "hai trăm" (s043), "một lít" (s045), "được trả lại" (s061), "hoàn tiền" (s062). Với 6 câu này, bộ thử không cho biết Gemini có hiểu cách viết mới hay không.

| | Rule và Gemini | Chỉ rule |
|---|---|---|
| Cả 100 câu | 97 | 84 |
| Bỏ 6 câu trùng cụm | 91 trên 94 | 84 trên 94 |

Khoảng cách giảm từ 13 câu xuống 7 câu. Tính từ kết quả thô đã lưu, không gọi lại Gemini.

## Bộ câu khó

Thêm ngày 25/12/2026, chấm ngày 29/12/2026. `data/ai-eval/hard.json` có 60 câu dễ làm sai: có ngày tháng, số trong tên món, tổng kèm chi tiết, chia tiền, giảm giá, rút tiền, câu cố tình điều khiển AI. Lệnh: `npm run eval:hard -- --kept`.

| Chỉ dùng rule | Kết quả |
|---|---|
| Câu đọc đúng hoàn toàn | 13 trên 60 (khoảng tin cậy 95%: 13,1% đến 33,6%) |
| Số tiền đưa ra thừa hoặc sai | 57 |
| Khoản bị bỏ sót | 9 |

- Rule chưa được sửa theo bộ này. Đây là mốc để so khi sửa.
- Gemini chưa được chấm trên bộ này.
- Cùng một AI soạn câu và viết rule, nên bộ này không độc lập. Cần câu do người thật gõ.
- Lỗi thường gặp nhất là đọc số không phải tiền thành tiền, ví dụ "điện tháng 11 450k" ra thêm khoản 11.000đ. Người dùng vẫn thấy và sửa được trước khi lưu.

Kết quả này không gộp với 97/100 và 84/100. Hai số đó là của bộ 100 câu, chấm ngày 18/11/2026, khoảng tin cậy 95% là 91,5% đến 99,0% và 75,6% đến 89,9%.

## Đường lùi

Rule đọc thay trong mọi trường hợp dưới đây. Người dùng vẫn nhận được các khoản để kiểm tra, không gặp thông báo lỗi. Nhãn trên màn hình đổi từ "AI đề xuất" sang "Đọc nhanh, hãy kiểm tra kỹ".

| Khi nào | `fallbackReason` |
|---|---|
| Không có `GEMINI_API_KEY` | `no_key` |
| Gemini trả lời quá 5 giây | `timeout` |
| Gemini báo lỗi, kể cả hết hạn mức (429) | `http_429`, `http_503`... |
| Một người gọi quá 6 lần mỗi phút hoặc 60 lần mỗi ngày | `limit_caller` |
| Cả ứng dụng gọi quá 12 lần mỗi phút hoặc 400 lần mỗi ngày | `limit_app` |
| Không đếm được số lần gọi vì database lỗi | `limit_unavailable` |

Lý do được ghi vào event `allowance_ai_parsed`. Từ 29/12/2026, màn ghi nhanh nói rõ câu được gửi tới Google khi Gemini đang bật, và nói câu được đọc trong ứng dụng khi Gemini tắt. Dù AI hay rule đọc thì kết quả đều qua cùng một bước kiểm tra, và chỉ được lưu sau khi người dùng xác nhận.

## Giới hạn số lần gọi

`/api/ai/parse` là địa chỉ công khai, mỗi lần gọi dùng hạn mức Gemini của dự án. Phần này nằm trong `lib/ai/limit.ts`.

- Đếm trong bảng `ai_usage`, vì các instance trên Vercel không dùng chung bộ nhớ.
- Bộ đếm cũ nằm lại trong bảng, tối đa bốn dòng cho mỗi lần gọi. Ứng dụng không có câu xóa nào.
- Người gọi được nhận ra bằng mã băm của địa chỉ IP, đổi mỗi ngày. Không lưu IP. Những người dùng chung một mạng sẽ dùng chung lượt.
- "Phút" và "ngày" tính theo giờ UTC, ngày mới bắt đầu lúc 07:00 giờ Việt Nam.
- Lần gọi bị từ chối không trừ vào lượt trong ngày.
- 12 lần mỗi phút dựa trên nhịp 4,5 giây mà `eval:ai` đang dùng. 400 lần mỗi ngày là số tự chọn. Hạn mức thật của khóa xem trong AI Studio, rồi chỉnh bằng các biến `AI_LIMIT_*` trong `.env.example`.
- Đặt `AI_LIMIT_APP_DAY=0` để tắt hẳn Gemini mà không cần sửa code.

Muốn chấm lại 100 câu qua bản đã deploy thì tạm nâng `AI_LIMIT_CALLER_DAY` và `AI_LIMIT_CALLER_MINUTE`, nếu không từ câu 61 sẽ do rule đọc.

## Khi có người dùng thật

Chỉ số cần xem là tỉ lệ khoản bị sửa hoặc xóa trước khi lưu, có sẵn trong event `allowance_ai_confirmed`. Đề xuất, chưa kiểm chứng: nếu hơn 10% số khoản AI đọc bị sửa hoặc xóa trong một tuần thì tắt Gemini, thêm các câu sai vào bộ thử rồi chấm lại.
