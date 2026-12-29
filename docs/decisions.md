# Quyết định sau bài nộp, và những việc cố ý không làm

Viết ngày 29/12/2026, có AI hỗ trợ. **Các quyết định 1 đến 4 là đề xuất, chờ Huy xác nhận.** Quyết định của bài nộp (RICE, chỉ hiện số sau khi trả, không hiện số âm) không đổi.

## 1. Khoản trả ngoài app được nối với hóa đơn, người dùng xác nhận (BR05)

**Vấn đề.** Trả tiền nhà qua ngân hàng rồi tự ghi: 3 triệu bị trừ, 3 triệu vẫn được giữ, hôm sau còn 15.000đ thay vì 130.000đ.

| Phương án | Được | Mất |
|---|---|---|
| **Gợi ý, người dùng thấy và đổi được** | Sai thì người dùng sửa được ngay | Thêm một lựa chọn mỗi lần trả hóa đơn |
| Tự nối, không hỏi | Không thêm bước | Nối nhầm thì tiền nhà hết được giữ, người dùng tiêu dư 3 triệu |
| Để Gemini đoán | Hiểu nhiều cách viết hơn | Không giải thích được, và câu ghi phải gửi đi |

**Cái giá.** Nối một khoản đã ghi từ mấy hôm trước thì số của các ngày sau khoản đó trên Lịch được tính lại. Đây là ngoại lệ so với BR10 (ngày đã qua giữ nguyên), chấp nhận vì số cũ là số sai.
**Kiểm bằng** `tests/api/bills.test.ts`.

## 2. Tiền mặt ước lượng được trừ thật, theo tuần (BR11)

**Vấn đề.** Phần dự phòng chỉ giảm số của hôm nay, hôm sau quay lại quỹ. Tiêu đúng số được cho vẫn vượt tới 51,8%.

| Phương án | Được | Mất |
|---|---|---|
| **Câu trả lời tính cho tuần vừa hết và làm dự phòng cho tuần sau. Bỏ qua thì dùng câu gần nhất** | Tiêu đúng số được cho thì không vượt, khi đủ ba điều kiện | Sáng thứ Hai sau lần trả lời đầu tiên, số giảm rõ (ví dụ tháng 12: 193.000đ còn 131.000đ) |
| Chỉ cộng dồn dự phòng của tuần sau | Số giảm ít hơn | Bỏ câu người dùng vừa khai về tuần này. Tháng 12 vẫn vượt 5% đến 10,7% |
| Bỏ qua câu hỏi thì về 0đ, như bài nộp | Giữ nguyên bài nộp | Trả lời một lần rồi thôi thì vượt 32,1% |
| So từng ngày thay vì từng tuần | Dễ tính | Mua 350.000đ một lần vào thứ Bảy bị tính thành 650.000đ |

**Cái giá.** Con số thấp hơn trước. Bảng Chủ nhật cho xem trước số của ngày mai để người dùng không bất ngờ.
**Giới hạn.** Vẫn vượt ngân sách khi tiền mặt thật cao hơn mức giữa của khoảng đã chọn, khi trả lời lần đầu lúc tháng đã qua vài tuần, hoặc khi tiền mặt lớn hơn ngân sách. Số cụ thể ở [`business-rules.md`](business-rules.md).
**Kiểm bằng** `tests/unit/budget-invariant.test.ts`.

## 3. Tiền hoàn lớn chia cho cả tháng (BR02)

**Vấn đề.** Nhận 2 triệu hoàn cho món mua tuần trước thì thẻ mời tiêu 2.245.000đ trong một ngày.
**Chọn.** Tiền hoàn bù khoản đã tiêu trước đó trong ngày, phần dư chia cho các ngày còn lại.
**Đã loại.** Thêm cột ghi khoản hoàn thuộc giao dịch nào: đúng hơn, nhưng phải đổi bảng và prototype không có màn hoàn tiền. MoMo có mã giao dịch gốc, nên hệ thống thật nên dùng mã đó.
**Cái giá.** Hoàn tiền của món mua tuần trước mà cùng ngày đã tiêu thì phần đã tiêu được bù trước.

## 4. Con số theo ngân sách, không theo số dư ví

**Vấn đề.** Lương về trễ thì thẻ vẫn hiện số được tiêu dù ví không còn tiền.
**Chọn.** Giữ cách tính theo ngân sách và nói rõ ở màn Vì sao.
**Đã loại.** Chặn con số theo số dư ví: MoMo không biết tiền ở ngân hàng hay tiền mặt, nên người để ít tiền trong ví sẽ luôn thấy số quá thấp.
**Cái giá.** Người đang thiếu tiền thật phải tự biết. Xem lại quyết định này nếu người dùng thử nhầm con số với số dư.

## Cố ý không làm

| Việc | Vì sao |
|---|---|
| Kỳ lương thay cho tháng dương lịch | Cần hỏi người dùng nhận lương ngày nào và có lệch tháng không. Chưa có ai để hỏi |
| Một hóa đơn trả nhiều lần, cộng dồn tới khi đủ | Chọn "Còn trả tiếp" thì khoản trước tính là chi thường, lần cuối nối với hóa đơn. Không sai số tiền, chỉ giữ nhiều hơn cần thiết trong lúc chờ |
| Liên kết ngân hàng | Điểm RICE thấp nhất trong bài nộp (6 điểm, 15 người-tháng) |
| Chặn hoặc cảnh báo ở bước xác nhận thanh toán | Quyết định D6 của bài nộp: không làm gián đoạn giao dịch |
| Sửa rule đọc câu cho đủ 60 câu khó | MoMo đã có ghi khoản chi bằng chat. Ở đây rule chỉ là đường lùi |
| Báo giá chi phí AI | Chưa đo số token nên chưa có số để báo |
