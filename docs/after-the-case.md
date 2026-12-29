# Những phần thêm sau khi nộp case

Viết ngày 25/12/2026, có AI hỗ trợ viết code và tài liệu. Spec, RICE, kế hoạch sprint và mô phỏng của case giữ nguyên, không tính các phần dưới đây.

## Thử trước một khoản (`/try`)

**Vấn đề.** Case chọn chỉ hiện số còn lại sau khi thanh toán xong, để không làm gián đoạn giao dịch. Đổi lại, con số đó không giúp được cho khoản vừa mua. Người đang phân vân có nên mua không thì chưa có chỗ để hỏi.

**Cách làm.** Người dùng tự mở từ màn hình chính, nhập số tiền, rồi thấy hôm nay và mỗi ngày từ mai còn bao nhiêu khi mua và khi không mua.

- Màn hình thanh toán không đổi. Quyết định "bước xác nhận không hiện gì thêm" của case vẫn giữ.
- Dùng lại engine sẵn có: `tryPurchase` trong `lib/engine/tryout.ts` gọi `computeDay` hai lần, một lần có thêm khoản đang thử. Không có rule mới. Test kiểm tra kết quả trùng với khi trả tiền thật.
- Không lưu giao dịch. Phần tính chạy trong trình duyệt.

**Cách biết có ích.** Event `allowance_tried` ghi kết quả thuộc loại nào (trong phần hôm nay, quá hôm nay, quá phần còn lại của tháng), không ghi số tiền. Khi có người dùng thật cần xem hai điều: bao nhiêu người mở lại lần hai trong tuần, và sau khi thử thấy quá mức thì có bao nhiêu người vẫn trả một khoản làm hết phần hôm nay. Chưa có số liệu nào cho hai câu này.

**Giới hạn.** Kết quả giả sử hôm nay không mua thêm gì khác. Chi tiêu ngoài MoMo chưa ghi thì không được tính.

## Phần khác

- Giới hạn số lần gọi Gemini và ngưỡng chấm rule trong CI: xem `docs/ai-quality.md`.
- Hiệu ứng: số tiền và thanh tiến độ chuyển từ mức vừa xem sang mức mới, bảng trượt lên và xuống, thanh chỉ mục trượt khi chuyển tab, dấu thành công sau thanh toán. Chỉ dùng `transform` và `opacity`, tắt khi máy đặt giảm chuyển động.
- Phông chữ nằm trong ứng dụng thay cho Google Fonts.
- Màn hình Vì sao, Lịch và Cài đặt báo lỗi khi không tải được, trước đây quay mãi.

## Sửa lỗi và vận hành (25 đến 29/12/2026)

Có AI hỗ trợ tìm lỗi, viết code, test và tài liệu. Công thức và 14 business rule không đổi. Mỗi lỗi dưới đây được tái hiện ở máy trước khi sửa. Chưa có log để biết bản đang chạy từng gặp lỗi nào.

| Vấn đề | Trước | Sau | Kiểm chứng |
|---|---|---|---|
| Mất câu trả lời rồi bấm lại | Khoản 45.000đ bị trừ hai lần, còn 0đ | Ghi một lần, còn 45.000đ. Số tiền bị khóa tới khi bấm Kiểm tra lại | `tests/api/money.test.ts` |
| Ghi event lỗi sau khi đã ghi tiền | Báo lỗi 500 dù tiền đã ghi | Báo thành công, lỗi event ghi vào log | như trên |
| Ghi nhầm một khoản ngoài MoMo | Không bỏ được | Hoàn tác trong ngày, lưu bằng một dòng đảo | như trên |
| Nhiều người cùng xem | Chung một bộ dữ liệu, người này bấm thì người kia thấy | Mỗi trình duyệt một bộ | `tests/api/visitors.test.ts` |
| Hai instance khởi động cùng lúc | Có lúc một instance trả 500 tới khi bị tắt | 20/20 lần đều chạy | `tests/unit/setup.test.ts`, `docs/db.md` |
| Tắt rồi thiết lập lại trong tháng (BR10) | Số của các ngày đã qua bị đổi | Giữ nguyên | `tests/api/months.test.ts` |
| Sang tháng mới | Phải thiết lập lại từ đầu | Một lần bấm để dùng lại mức tháng trước | như trên |
| Mất mạng, máy chủ lỗi | Hiện "Failed to fetch" | Câu tiếng Việt, nút ghi tiền chờ có mạng | `e2e/a11y.spec.ts` |
| Tương phản chữ trắng trên nút hồng | 3,9:1 | 4,8:1. Màu `#D61F83` không có trong bộ màu MoMo | như trên |

### Đánh đổi

- **Hoàn tác chỉ trong ngày.** Sang hôm sau thì số của ngày cũ đã dùng để chia cho các ngày còn lại, nên không sửa ngược. Đổi lại, phát hiện nhầm muộn thì chưa có cách sửa.
- **Không ghi khoản khi mất mạng.** Khoản gửi muộn có thể rơi sang ngày khác và làm sai con số chính. Đổi lại, người dùng phải nhớ ghi sau.
- **Dữ liệu của người xem không tự xóa.** Ứng dụng không có câu xóa nào, nên bảng chỉ lớn thêm. Có giới hạn số bộ mỗi ngày và số giao dịch mỗi bộ.
- **BR12 khi sang tháng.** Xem ghi chú trong `docs/business-rules.md`.

### Số đo ngày 29/12/2026

Hai bản chạy trên cùng một máy 2 CPU, build production. Database là Postgres 16 trên máy, cộng thêm 15 ms cho mỗi lượt hỏi để giả định độ trễ mạng. Chưa đo trên Neon thật.

| | Bản trước | Bản này |
|---|---|---|
| Lượt hỏi database để hiện trang chủ | 9 | 0 với người mới, 1 với người đã ghi khoản |
| `/api/state`, trung vị 9 lần | 95 ms | 28 ms |
| Một lần thanh toán, p95 của 200 lần | 183 ms | 49 ms |
| Một lần thanh toán, database trong tiến trình | 22 ms | 19 ms |
| LCP trang chủ, 1,6 Mbps, trễ 150 ms, CPU chậm 4 lần, trung vị 7 lần | 1.860 ms | 624 ms với người mới, 616 ms với người đã ghi khoản |
| LCP trang chủ, không giới hạn mạng | 244 ms | 136 ms với người mới, 396 ms với người đã ghi khoản |

- Người đã ghi khoản, trên mạng nhanh, thấy trang chủ **chậm hơn** bản trước khoảng 150 ms. Trang hiện khung trước rồi mới thay bằng số.
- Con số 12 ms trong case là phần tính cộng thêm vào lúc thanh toán, đo ngày 18/11/2026 với database trong tiến trình. Bản này đọc lại dữ liệu ngay trong lượt ghi, nên phần tính còn 1 ms (p95), nhưng không so trực tiếp với 12 ms được. Nên so tổng thời gian của một lần thanh toán.

Số gốc: `sim/out/latency.json` (18/11) và `sim/out/latency-2026-12-29.json`. LCP đo bằng Playwright, kịch bản không nằm trong repo.
