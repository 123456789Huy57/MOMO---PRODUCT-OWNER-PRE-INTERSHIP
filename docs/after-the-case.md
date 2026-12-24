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
- Các truy vấn không phụ thuộc nhau được hỏi cùng lúc (`loadCtx` trong `lib/data.ts`).
- Màn hình Vì sao, Lịch và Cài đặt báo lỗi khi không tải được, trước đây quay mãi.
