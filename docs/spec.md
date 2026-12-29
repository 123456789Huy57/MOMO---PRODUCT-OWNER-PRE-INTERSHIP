# Spec rút gọn: từ story tới test

Viết ngày 29/12/2026, có AI hỗ trợ. Spec gốc nằm trong báo cáo Part 2, chưa có trong repo. File này chỉ gom những gì đọc được từ code và test, để người xem repo tra được các mã FR, NFR, US.

- **[Bài nộp]**: có trong commit ngày 18/11/2026.
- **[29/12/2026]**: thêm hoặc sửa sau khi nộp.

## Bốn luồng chi tiết

### Luồng 1. Trả hóa đơn ngoài app

Trang giữ sẵn 3 triệu tiền nhà từ đầu tháng và trả qua app ngân hàng ngày 5. Trang cần số tiền hôm nay không bị trừ thêm lần nữa. Story: US03, US08. Yêu cầu: FR04, FR11. Rule: BR05. Màn hình: `/`, `/quick-add`.

```mermaid
flowchart TD
  A[Ghi một khoản ngoài MoMo] --> B{Giống hóa đơn đang giữ?}
  B -- Không --> C[Khoản chi thường]
  B -- Giống từ hai hóa đơn --> D[Liệt kê hết, không chọn sẵn]
  B -- Có nhắc tên, hoặc không tên mà đúng số tiền --> E[Hiện lựa chọn, không chọn sẵn]
  B -- Chỉ gồm tên hóa đơn, lệch tối đa 20% --> F[Chọn sẵn, người dùng thấy trước khi lưu]
  D --> G{Người dùng chọn hóa đơn?}
  E --> G
  F --> G
  G -- Không --> C
  G -- Có --> H{Trả dưới 80% số đã giữ?}
  H -- Không --> I[Nối: số hôm nay không đổi, hóa đơn hết được giữ]
  H -- Có --> J{Đã trả đủ?}
  J -- Đã trả đủ --> I
  J -- Còn trả tiếp --> K[Khoản chi thường, hóa đơn vẫn được giữ đủ]
  I -- Bỏ nối hoặc hoàn tác --> C
```

| Mã | Given | When | Then | Test |
|---|---|---|---|---|
| AC1.1 [Bài nộp] | Tiền điện 400.000đ đang được giữ | Khoản trả đã có mã hóa đơn | Số hôm đó và hôm sau không đổi | `tests/unit/rules.test.ts` › paying the power bill on day 20 leaves the day’s remaining and the next allowance unchanged |
| AC1.2 [29/12/2026] | Ngày 5/12, đang được tiêu 125.000đ | Ghi 3 triệu và chọn Tiền nhà | Hôm đó vẫn 125.000đ, hôm sau 130.000đ | `tests/api/bills.test.ts` › linked: day 5 does not change, day 6 is 130,000đ and the rent leaves the list |
| AC1.3 [29/12/2026] | Đã ghi 3 triệu mà không nối, hôm sau còn 15.000đ | Bấm Đã trả, chọn khoản đã ghi | Thành 130.000đ. Bỏ nối thì về 15.000đ | `tests/api/bills.test.ts` › saved without a link on day 5, linked on day 6: 15,000đ becomes 130,000đ; taken off, 15,000đ again |
| AC1.4 [29/12/2026] | Tiền nhà giữ 3 triệu | Trả 1,5 triệu | App hỏi đã trả đủ chưa. Còn trả tiếp thì vẫn giữ | `tests/api/bills.test.ts` › much less than kept: asks; "more to come" keeps the bill held |
| AC1.5 [29/12/2026] | Hai tab cùng thấy tiền nhà chưa trả | Cả hai cùng ghi đã trả | Một khoản được ghi, khoản kia bị từ chối | `tests/api/bills.test.ts` › the one that comes second is refused, although it saw the bill unpaid |

### Luồng 2. Ước lượng tiền mặt tối Chủ nhật

Hạnh tiêu nhiều tiền mặt và không ghi từng khoản. Hạnh trả lời một câu mỗi tuần để con số bớt sai. Story: US09. Yêu cầu: FR13. Rule: BR11. Màn hình: `/sunday`, `/explain`.

| Mã | Given | When | Then | Test |
|---|---|---|---|---|
| AC2.1 [Bài nộp] | 19:00 Chủ nhật | Mở câu hỏi, chọn 200.000đ đến 500.000đ | Từ thứ Hai mỗi ngày giữ lại 50.000đ | `e2e/acceptance.spec.ts` › US09 Sunday sheet with four ranges sets E for the next 7 days |
| AC2.2 [29/12/2026] | Tối 15/11, Trang chưa trả lời lần nào | Chọn 200.000đ đến 500.000đ | Bảng báo trước 46.000đ mỗi ngày, thứ Hai đúng 46.000đ. Các dòng ở Vì sao cộng lại bằng số đã chi | `tests/api/cash.test.ts` › Monday shows the amount the Sunday sheet announced, and the explanation adds up |
| AC2.3 [29/12/2026] | Đang có dự phòng 50.000đ một ngày | Tự ghi 50.000đ tiền chợ | Số hôm nay không đổi. Ghi thêm 20.000đ thì giảm 20.000đ | `tests/api/cash.test.ts` › cash inside the reserve leaves today unchanged, and is not deducted again the next day |
| AC2.4 [29/12/2026] | Tuần trước đã trả lời | Bỏ qua câu hỏi tuần này | Vẫn giữ 50.000đ mỗi ngày. Bài nộp: về 0đ | `tests/api/cash.test.ts` › skipping the next question keeps the reserve |
| AC2.5 [29/12/2026] | Đủ ba điều kiện ghi trong `business-rules.md` | Mỗi ngày tiêu đúng số được cho | Cuối tháng không vượt ngân sách | `tests/unit/budget-invariant.test.ts` › stays in the budget: every range, answers skipped at random |

### Luồng 3. Thanh toán rồi mất mạng

Người dùng bấm thanh toán, máy chủ đã ghi nhưng câu trả lời không về tới máy. Story: US05. Yêu cầu: FR06, FR09, NFR03. Màn hình: `/pay`.

| Mã | Given | When | Then | Test |
|---|---|---|---|---|
| AC3.1 [Bài nộp] | Phần tính chậm hơn 300 ms | Thanh toán xong | Màn hình thành công vẫn hiện, không có dòng số còn lại | `e2e/acceptance.spec.ts` › US05 success screen shows remaining; hidden when the engine is late |
| AC3.2 [25/12/2026] | Đã ghi 45.000đ, câu trả lời bị mất | Bấm Kiểm tra lại, kể cả sau khi tải lại trang | Khoản đó chỉ có một dòng, còn 45.000đ | `e2e/acceptance.spec.ts` › A lost answer: the amount is locked, checking again saves nothing twice, also after a reload |
| AC3.3 [25/12/2026] | Đang mất mạng | Mở màn ghi khoản | Nút ghi tiền bị khóa, chữ đã gõ còn nguyên | `e2e/a11y.spec.ts` › without a network: money buttons wait, what was typed stays, /try still answers |

### Luồng 4. Thiết lập giữa tháng

Khoa bắt đầu dùng ngày 11. Các ngày trước đó Khoa chưa từng thấy con số nào. Story: US01 đến US04. Yêu cầu: FR01, FR02, FR04. Rule: BR12, BR13, BR14. Màn hình: `/setup`, `/calendar`.

| Mã | Given | When | Then | Test |
|---|---|---|---|---|
| AC4.1 [Bài nộp] | Có 3 tháng dữ liệu | Mở thiết lập | Ngân sách gợi ý 3.100.000đ, sửa được | `e2e/acceptance.spec.ts` › US01 suggested budget, editable |
| AC4.2 [Bài nộp] | Ngân sách 3.100.000đ | Đặt để dành 2 triệu | Không bấm Bắt đầu được | `e2e/acceptance.spec.ts` › US02 savings goal lowers the preview; above 50% refused |
| AC4.3 [29/12/2026] | Thiết lập ngày 11, ngày 11 đến 14 đều tiêu quá | Mở app mỗi sáng | Chỉ được gợi ý xem lại ngân sách từ sáng ngày 15. Lịch không có số cho ngày 1 đến 10 | `tests/api/start.test.ts` › Khoa sets up on day 11: no amount for days 1 to 10, no reminder before four real days |

## Trạng thái của thẻ

Theo hàm `cardState` trong `lib/engine/allowance.ts`.

```mermaid
stateDiagram-v2
  [*] --> notsetup
  notsetup --> normal: thiết lập xong
  normal --> low: còn dưới 20% của hôm nay
  low --> usedup: tiêu hết phần hôm nay
  normal --> usedup: một khoản vượt phần hôm nay
  usedup --> normal: sang ngày mới, ngân sách tháng còn
  low --> normal: sang ngày mới, hoàn tác hoặc nhận tiền hoàn
  usedup --> low: hoàn tác hoặc nhận tiền hoàn
  usedup --> exhausted: sang ngày mới, không còn phần để chia
  exhausted --> normal: tăng ngân sách hoặc giảm để dành
  normal --> notsetup: tắt tính năng hoặc sang tháng mới
```

## Bảng tra mã

Cột "Nguồn nghĩa": **chú thích** là câu có sẵn trong code hoặc tên test; **suy từ code** là đoán từ hành vi, có thể khác spec gốc.

| Mã | Nghĩa | Nguồn nghĩa | Ở đâu |
|---|---|---|---|
| US01 | Ngân sách được gợi ý và sửa được | chú thích | `/setup` |
| US02 | Đặt tiền để dành, quá 50% thì từ chối | chú thích | `/setup` |
| US03 | Danh sách hóa đơn, bỏ chọn thì số tăng | chú thích | `/setup` |
| US04 | Thẻ hiện trong 1 giây sau khi thiết lập | chú thích | `/` |
| US05 | Số còn lại ở màn thành công, ẩn nếu tính chậm | chú thích | `/pay` |
| US06 | Không hiện số âm, có số ước tính ngày mai | chú thích | `/` |
| US07 | Giải thích từng khoản trong công thức | chú thích | `/explain` |
| US08 | Ghi nhanh thì số hôm nay giảm ngay. Từ 29/12: trừ khi khoản đó nằm trong phần đã giữ | chú thích | `/quick-add` |
| US09 | Câu hỏi Chủ nhật với bốn khoảng | chú thích | `/sunday` |
| US10 | Thao tác được ghi thành event | chú thích | `/admin/funnel` |
| FR01 | Gợi ý ngân sách theo tháng giữa của 3 tháng gần nhất | chú thích | `lib/engine/suggest.ts` |
| FR02 | Ít hơn 30 ngày dữ liệu thì đưa ba mức có sẵn | chú thích | `lib/engine/suggest.ts` |
| FR04 | Chọn hóa đơn nào được giữ tiền | suy từ code | `lib/engine/types.ts` |
| FR06 | Khoản tiêu trong ngày làm giảm số còn lại | chú thích | `lib/engine/allowance.ts` |
| FR08 | Lịch: số của từng ngày đã qua và hôm nay | chú thích | `/calendar` |
| FR09 | Số còn lại chỉ hiện sau khi thanh toán thành công | chú thích | `/pay` |
| FR10 | Màn Vì sao, có phần chi tiêu MoMo thấy được | chú thích | `/explain` |
| FR11 | Ghi khoản chi ngoài MoMo | chú thích | `/quick-add` |
| FR12 | Đánh dấu khoản chuyển là không phải chi tiêu | chú thích | `/quick-add` |
| FR13 | Ước lượng tuần cho tiền ngoài MoMo | chú thích | `/sunday` |
| FR14 | Tin tốt sau ngày tiêu trong mức, tối đa hai lần trong 7 ngày | chú thích | `lib/engine/allowance.ts` |
| FR15 | Đổi ngân sách, để dành, thông báo, tắt tính năng | chú thích | `/settings` |
| NFR01 | Thời gian hiện thẻ | suy từ code | `sim/latency.ts` |
| NFR02 | Thời gian phần tính cộng vào lúc thanh toán | suy từ code | `sim/latency.ts` |
| NFR03 | Quá 300 ms thì bỏ dòng số còn lại | chú thích | `app/api/payments/route.ts` |
| NFR04 | Tiền là số nguyên, đơn vị đồng | chú thích | `lib/engine/money.ts` |
| NFR05 | Ngày tính theo giờ Việt Nam | chú thích | `lib/engine/time.ts` |
| NFR06 | Cần đồng ý xử lý dữ liệu trước khi bắt đầu | suy từ code | `app/api/setup/route.ts` |
| NFR07 | Tính mỗi đêm cho 420.000 người | suy từ code | `sim/bench.ts` |
| NFR08 | Không chỉ dựa vào màu để phân biệt | suy từ code | `/calendar` |
| D2 | Kho dữ liệu Daily allowances | chú thích | `lib/data.ts` |
| D6 | Quyết định: bước xác nhận thanh toán không hiện gì thêm | chú thích | `/pay` |
| S1, S3, S4, S5, S6, S7, S9 | Mã màn hình: thiết lập, lịch, vì sao, thanh toán, ghi nhanh, Chủ nhật, cài đặt | chú thích | `app/` |

Không thấy trong repo: FR03, FR05, FR07, S2, S8. Cần báo cáo Part 2 để điền.

`tests/unit/traceability.test.ts` báo lỗi nếu code nhắc một mã FR, NFR, US, D hoặc S mà bảng trên không có, hoặc bảng tiêu chí trỏ tới một test không tồn tại.
