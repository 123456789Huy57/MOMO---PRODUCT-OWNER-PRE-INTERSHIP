# 14 business rule và nơi kiểm chứng

Bảng tra cứu, lập ngày 24/12/2026 từ code và test đang có trong repo. BR01 đến BR13 nằm trong spec của báo cáo Part 2, BR14 được thêm khi làm prototype.
`tests/unit/traceability.test.ts` báo lỗi nếu một rule trong bảng này không có test, hoặc có test mà không có trong bảng.

| Rule | Nội dung | Code |
|---|---|---|
| BR01 | Nạp, rút và chuyển tiền giữa các tài khoản của mình không tính là chi tiêu | `lib/engine/rules.ts` |
| BR02 | Tiền hoàn trừ vào khoản đã tiêu trước đó trong ngày nhận. Phần còn dư chia đều cho các ngày còn lại, kể cả hôm nay | `lib/engine/allowance.ts` |
| BR03 | Chuyển tiền cho người khác tính là chi tiêu, trừ khi người dùng đánh dấu không phải | `lib/engine/rules.ts` |
| BR04 | Trả bằng Ví Trả Sau vẫn là chi tiêu. Hạn mức trả sau không được cộng vào ngân sách | `lib/engine/rules.ts` |
| BR05 | Hóa đơn định kỳ đã giữ tiền từ trước thì khi trả không bị trừ thêm lần nữa. Khoản trả ngoài app phải được nối với hóa đơn | `lib/engine/rules.ts`, `lib/engine/bills.ts` |
| BR06 | Không bao giờ hiện số âm. Tiêu quá thì báo đã dùng hết phần hôm nay | `lib/engine/allowance.ts` |
| BR07 | Số tiền làm tròn xuống đến 1.000đ | `lib/engine/money.ts` |
| BR08 | Tiêu quá hoặc tiêu ít hơn một ngày thì phần chênh chia đều cho các ngày còn lại | `lib/engine/allowance.ts` |
| BR09 | Hết ngân sách tháng, hoặc phần còn lại chỉ đủ cho tiền mặt đã ước lượng, thì ngừng hiện số tiền mỗi ngày | `lib/engine/allowance.ts` |
| BR10 | Đổi ngân sách hoặc mục tiêu thì áp dụng từ hôm đó, các ngày đã qua giữ nguyên | `lib/engine/allowance.ts` |
| BR11 | Tiền ngoài MoMo của mỗi tuần là số lớn hơn giữa mức ước lượng của các ngày đã qua và khoản tự ghi. Mức mỗi ngày bằng mức giữa của khoảng đã chọn chia 7 | `lib/engine/offmomo.ts` |
| BR12 | Chỉ mở cho người có từ 15 lần thanh toán qua MoMo trong 30 ngày gần nhất | `lib/engine/rules.ts` |
| BR13 | Mục tiêu để dành tối đa bằng một nửa ngân sách | `lib/engine/rules.ts` |
| BR14 | Dùng hết phần hôm nay từ 4 trong 7 ngày gần nhất thì gợi ý xem lại ngân sách. Từ 29/12/2026, không tính các ngày trước khi thiết lập | `lib/engine/allowance.ts` |

## Ghi chú thêm sau khi nộp case (25/12/2026)

- **BR12 khi sang tháng mới.** Người đã có kế hoạch ở tháng liền trước không phải qua điều kiện 15 lần thanh toán lần nữa. Đây là quyết định sản phẩm: một tháng ít trả qua MoMo không nên làm mất tính năng đang dùng. Đổi lại, con số của người đó có thể kém sát hơn vì MoMo thấy ít khoản chi hơn. Người mới vẫn theo đúng BR12.
- **BR10 khi tắt rồi thiết lập lại trong cùng tháng.** Các ngày đã qua giữ nguyên số. Hóa đơn giữ lựa chọn của lần đầu và không sửa được trong tháng đó.

Kiểm chứng: `tests/api/months.test.ts`.

## BR11 đổi ngày 29/12/2026

Có AI hỗ trợ tìm lỗi, viết rule và test. Lý do và phương án bị loại ở [`decisions.md`](decisions.md).

**Bài nộp.** Phần dự phòng chỉ làm giảm số của hôm nay. Hôm sau phần đó quay lại quỹ chung, nên tiền mặt không bao giờ được trừ. Người trả lời đúng mọi Chủ nhật và tiêu đúng số được cho vẫn vượt ngân sách 51,8% (tháng 11/2026, 6 triệu, mức 500.000đ đến 1 triệu) hoặc 16,9% (tháng 2/2027, 8 triệu, mức 200.000đ đến 500.000đ).

**Rule mới.** Tuần tính từ thứ Hai đến Chủ nhật, chỉ lấy các ngày trong tháng.

1. Câu trả lời tối Chủ nhật là số của tuần vừa hết, đồng thời là dự phòng cho tuần sau. Mỗi ngày bằng mức giữa của khoảng chia 7.
2. Tiền ngoài MoMo của một tuần là số lớn hơn giữa mức ước lượng của các ngày đã qua và khoản người dùng tự ghi. Khoản trả hóa đơn đã giữ không nằm trong đây.
3. Khoản tự ghi hôm nay lấy từ phần dự phòng của tuần này trước. Chỉ phần vượt mới trừ vào số hôm nay. Khi khoản tự ghi đã đủ mức của cả tuần thì ngừng giữ thêm.
4. Bỏ qua câu hỏi thì dùng câu trả lời gần nhất. Chọn "Gần như không có" mới về 0đ. Trong bài nộp, bỏ qua là về 0đ.

**Ví dụ tính tay cả tháng.** Tháng 12/2026, ngân sách 6 triệu, không để dành, không hóa đơn. Tiền mặt thật 50.000đ mỗi ngày, không ghi. Trả lời 200.000đ đến 500.000đ, lần đầu tối 6/12. Đơn vị: nghìn đồng.

| Ngày | Cách tính | Mỗi ngày | Cộng dồn qua MoMo | Cộng dồn tiền mặt |
|---|---|---|---|---|
| 1 đến 6 | 6.000 ÷ 31, chưa biết có tiền mặt | 193 | 1.158 | 300 |
| 7 | (6.000 − 1.158 − 300) ÷ 25 − 50 = 131,7 | 131 | 1.289 | 350 |
| 8 đến 14 | phần còn lại chia đều, trừ 50 | 131 | 2.206 | 700 |
| 15 đến 31 | tăng 1 vì mỗi ngày trước đều làm tròn xuống | 132 | 4.450 | 1.550 |

Tổng 6.000, đúng ngân sách. Với rule cũ, cùng tháng này tiêu hết 7.500, vượt 25%.

**Khi nào tiêu đúng số được cho thì không vượt ngân sách.** Cần đủ ba điều kiện: tiền mặt thật không quá mức giữa của khoảng đã chọn; câu trả lời đầu tiên có từ Chủ nhật đầu tháng hoặc trước đó; tiền mặt ước lượng cả tháng nằm trong ngân sách sau khi trừ để dành và hóa đơn. Ngoài các điều kiện này thì vẫn vượt:

| Trường hợp (6 triệu nếu không ghi khác) | Vượt |
|---|---|
| Tiền mặt sát trần 500.000đ mỗi tuần, tháng 12 | 11,1% |
| Tiền mặt sát trần 1 triệu mỗi tuần, tháng 12 | 18,4% |
| Trả lời lần đầu ngày 15/11, các tuần trước đó app không biết | 6,7% |
| Ngân sách 3 triệu, mức 500.000đ đến 1 triệu, tháng 12 | 29,9% |
| Ngân sách 4 triệu, cùng mức | 2,4% |

Còn một trường hợp không có số chung: tuần nào khoản tự ghi đã lớn hơn mức ước lượng (ví dụ một món 2 triệu) thì tiền mặt lặt vặt không ghi của tuần đó không được trừ thêm.

Trường hợp ngân sách nhỏ hơn tiền mặt, thẻ báo không còn phần mỗi ngày và không đưa ra số tiền. Kiểm chứng: `tests/unit/budget-invariant.test.ts`, `tests/api/cash.test.ts`.

## BR02 đổi ngày 29/12/2026

**Bài nộp:** tiền hoàn cộng hết vào ngày nhận. Ngày 21/12 đang được tiêu 245.000đ, nhận 2 triệu hoàn cho món mua tuần trước thì thẻ hiện 2.245.000đ cho riêng hôm đó.

**Từ 29/12.** Duyệt các khoản trong ngày theo giờ.

- Tiền hoàn bù khoản đã tiêu trước nó trong ngày. Tiêu 60.000đ rồi được hoàn 20.000đ: đã tiêu 40.000đ, như bài nộp.
- Phần dư vào quỹ của tháng: (2.700.000 + 2.000.000) ÷ 11 = 427.000đ mỗi ngày.
- Khoản tiêu sau khi nhận hoàn được trừ đủ: tiêu 60.000đ thì còn 367.000đ, tiêu 1 triệu thì hết phần hôm nay.

**Giới hạn.** Hoàn 2 triệu rồi mua lại đúng món đó trong ngày thì thẻ báo hết phần hôm nay, dù cả tháng không tiêu thêm. Số của ngày mai vẫn đúng: 2.700.000 ÷ 10 = 270.000đ. App không biết món mua sau thay cho món đã hoàn. Đoán theo số tiền thì ca "hoàn 2 triệu rồi tiêu 1 triệu cho việc khác" lại không được báo, nên giữ cách này.

Prototype không có màn hoàn tiền và bảng giao dịch không lưu khoản hoàn thuộc giao dịch nào, nên rule dựa vào thứ tự trong ngày. Hệ thống thật có mã giao dịch gốc thì nên dùng mã đó. Kiểm chứng: `tests/unit/rules.test.ts`.

## BR05 bổ sung ngày 29/12/2026

Rule của bài nộp không đổi, nhưng app chưa có cách nào để người dùng nói "khoản này là tiền nhà". Trả 3 triệu tiền nhà qua ngân hàng ngày 5/12 rồi tự ghi thì hôm sau thẻ còn 15.000đ, vì 3 triệu bị trừ và 3 triệu vẫn được giữ. Số đúng là (8.000 − 1.000 − 3.000 − 600) ÷ 26 = 130.000đ.

| Tình huống | App làm gì |
|---|---|
| Câu ghi chỉ gồm tên hóa đơn ("tiền nhà tháng 12") và lệch không quá 20% số tiền | Chọn sẵn "Tiền nhà, đã giữ 3.000.000đ", người dùng thấy và đổi được trước khi lưu |
| Có nhắc tới tên hóa đơn ("sửa điện"), hoặc không ghi tên mà đúng số tiền | Hiện lựa chọn, không chọn sẵn |
| "Tiền nhà hàng", "điện thoại", hoặc một khoản có tên khác trùng số tiền | Không hỏi |
| Giống từ hai hóa đơn trở lên | Liệt kê hết, không chọn sẵn |
| Trả dưới 80% số đã giữ | Hỏi "Đã trả đủ" hay "Còn trả tiếp". Còn trả tiếp thì khoản đó là chi tiêu thường, hóa đơn vẫn được giữ đủ |
| Trả lệch số đã giữ | Phần lệch tính từ ngày mai |
| Đã lỡ ghi từ trước, kể cả chuyển tiền qua MoMo | Bấm Đã trả ở dòng hóa đơn, app đưa ra khoản đã ghi để nối. Số của các ngày sau khoản đó được tính lại |
| Nối nhầm | Bỏ nối: hóa đơn được giữ lại, khoản kia thành chi tiêu thường |
| Hoàn tác khoản đã nối trong ngày | Hóa đơn được giữ lại |
| Hóa đơn đã trả rồi, trả lần nữa từ tab khác | Bị từ chối |
| Khoản chuyển đang đánh dấu "không phải chi tiêu" | Nối thì bỏ dấu đó. Đang nối thì không đánh dấu được |

Không chắc thì không chọn sẵn, vì chọn nhầm làm tiền của hóa đơn hết được giữ, còn không chọn thì sửa được bằng nút Đã trả. Kiểm chứng: `tests/unit/bills.test.ts`, `tests/api/bills.test.ts`.
