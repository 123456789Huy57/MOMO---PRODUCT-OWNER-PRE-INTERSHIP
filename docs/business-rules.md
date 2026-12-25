# 14 business rule và nơi kiểm chứng

Bảng tra cứu, lập ngày 24/12/2026 từ code và test đang có trong repo. BR01 đến BR13 nằm trong spec của báo cáo Part 2, BR14 được thêm khi làm prototype.
`tests/unit/traceability.test.ts` báo lỗi nếu một rule trong bảng này không có test, hoặc có test mà không có trong bảng.

| Rule | Nội dung | Code |
|---|---|---|
| BR01 | Nạp, rút và chuyển tiền giữa các tài khoản của mình không tính là chi tiêu | `lib/engine/rules.ts` |
| BR02 | Tiền hoàn làm giảm chi tiêu vào ngày nhận được | `lib/engine/rules.ts` |
| BR03 | Chuyển tiền cho người khác tính là chi tiêu, trừ khi người dùng đánh dấu không phải | `lib/engine/rules.ts` |
| BR04 | Trả bằng Ví Trả Sau vẫn là chi tiêu. Hạn mức trả sau không được cộng vào ngân sách | `lib/engine/rules.ts` |
| BR05 | Hóa đơn định kỳ đã giữ tiền từ trước thì khi trả không bị trừ thêm lần nữa | `lib/engine/rules.ts` |
| BR06 | Không bao giờ hiện số âm. Tiêu quá thì báo đã dùng hết phần hôm nay | `lib/engine/allowance.ts` |
| BR07 | Số tiền làm tròn xuống đến 1.000đ | `lib/engine/money.ts` |
| BR08 | Tiêu quá hoặc tiêu ít hơn một ngày thì phần chênh chia đều cho các ngày còn lại | `lib/engine/allowance.ts` |
| BR09 | Hết ngân sách tháng thì ngừng hiện số tiền mỗi ngày | `lib/engine/allowance.ts` |
| BR10 | Đổi ngân sách hoặc mục tiêu thì áp dụng từ hôm đó, các ngày đã qua giữ nguyên | `lib/engine/allowance.ts` |
| BR11 | Tiền dự phòng mỗi ngày bằng mức giữa của khoảng đã chọn chia 7, dùng trong 7 ngày | `lib/engine/rules.ts` |
| BR12 | Chỉ mở cho người có từ 15 lần thanh toán qua MoMo trong 30 ngày gần nhất | `lib/engine/rules.ts` |
| BR13 | Mục tiêu để dành tối đa bằng một nửa ngân sách | `lib/engine/rules.ts` |
| BR14 | Dùng hết phần hôm nay từ 4 trong 7 ngày gần nhất thì gợi ý xem lại ngân sách | `lib/engine/allowance.ts` |

## Ghi chú thêm sau khi nộp case (25/12/2026)

- **BR12 khi sang tháng mới.** Người đã có kế hoạch ở tháng liền trước không phải qua điều kiện 15 lần thanh toán lần nữa. Đây là quyết định sản phẩm: một tháng ít trả qua MoMo không nên làm mất tính năng đang dùng. Đổi lại, con số của người đó có thể kém sát hơn vì MoMo thấy ít khoản chi hơn. Người mới vẫn theo đúng BR12.
- **BR10 khi tắt rồi thiết lập lại trong cùng tháng.** Các ngày đã qua giữ nguyên số. Hóa đơn giữ lựa chọn của lần đầu và không sửa được trong tháng đó.

Kiểm chứng: `tests/api/months.test.ts`.
