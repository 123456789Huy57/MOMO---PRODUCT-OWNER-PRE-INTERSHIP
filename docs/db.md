# Database

Viết ngày 25/12/2026, có AI hỗ trợ.

## Các bảng

| Bảng | Một dòng là gì |
|---|---|
| `users` | Một người dùng demo, kèm đồng hồ demo và cài đặt thông báo |
| `allowance_plans` | Ngân sách và mục tiêu để dành của một người trong một tháng |
| `plan_versions` | Giá trị cũ trước một lần đổi, để số của các ngày đã qua giữ nguyên (BR10) |
| `recurring_bills`, `planned_bills` | Hóa đơn định kỳ, và hóa đơn nào được giữ tiền trong tháng |
| `transactions` | Một khoản tiền |
| `daily_allowances` | Kết quả tính của một ngày |
| `weekly_estimates` | Câu trả lời tối Chủ nhật (BR11) |
| `events` | Một thao tác trong kế hoạch đo lường |
| `ai_usage` | Bộ đếm số lần gọi |

Tiền là `BIGINT`, đơn vị đồng. Thời điểm là `TIMESTAMPTZ`. Ngày mới bắt đầu lúc 0 giờ Việt Nam, tính ở `lib/engine/time.ts`.

## Dữ liệu của từng người xem

Ba persona (Trang, Khoa, Hạnh) nằm trong `lib/personas.ts`. Database chỉ lưu phần người xem thêm vào.

- Chưa thao tác gì: trả lời thẳng từ code, không gửi câu nào tới database.
- Lần ghi đầu tiên: trình duyệt nhận một số ngẫu nhiên (`sid`), database có thêm một dòng `users` tên `<persona>~<mã băm của sid>`, các hóa đơn và kế hoạch của persona đó. Giao dịch chỉ gồm các khoản người xem tự thêm.
- Đặt lại: trình duyệt bỏ `sid` cũ. Không gửi câu nào tới database, dòng cũ nằm yên.
- Bộ dữ liệu bị mất, ví dụ do bản deploy cũ đặt lại: người xem bắt đầu lại từ đầu, không gặp lỗi.
- Giới hạn: 500 giao dịch mỗi bộ, 100 bộ mới mỗi địa chỉ IP mỗi ngày (`DEMO_NEW_SETS_PER_DAY`). Quá giới hạn thì vẫn xem được.

Trong `app`, `components` và `lib` không có câu DELETE nào, có test giữ điều này. Đổi lại, dòng cũ không tự mất. Đo ba bộ đã thử đủ các thao tác ghi: khoảng 1,7 KB mỗi bộ ở ba bảng `users`, `recurring_bills` và `transactions`, chưa tính chỉ mục và event.

## Mã của một giao dịch

Khóa chính chặn việc ghi trùng, nên mã được đặt theo khóa mà trình duyệt giữ cho mỗi lần bấm.

| Mã | Là gì |
|---|---|
| `<người>:p:<khóa>` | Một lần thanh toán |
| `<người>:m:<khóa>:<số thứ tự>` | Một khoản trong một lần ghi nhanh. Cả danh sách nằm trong một câu INSERT |
| `<người>:r:<mã gốc>` | Dòng đảo khi hoàn tác. Dòng gốc giữ nguyên, dòng đảo là tiền hoàn cùng thời điểm (BR02) |
| `<người>:o:<mã gốc>` | Bản sao mang dấu của người dùng, đứng thay khoản gốc: "không phải chi tiêu", hoặc nối với hóa đơn (từ 29/12/2026) |

## Nối khoản chi với hóa đơn (29/12/2026)

Cột `transactions.bill_id` có từ bản đầu nhưng trước ngày này chưa được ghi. Không đổi bảng.

- Ghi khoản mới kèm hóa đơn: `bill_id` nằm ngay trên dòng đó. Nối hoặc bỏ nối khoản đã có: ghi vào bản sao `:o:`.
- Dòng hoàn tác lấy hóa đơn theo dòng gốc, không theo cột của chính nó. Bản trước 29/12 ghi dòng hoàn tác không có `bill_id`.
- Bản trước đọc dữ liệu mới: bỏ qua `bill_id` và bản sao của khoản tự thêm, nên quay về cách tính cũ, không báo lỗi.
- Hai tab cùng trả một hóa đơn: transaction khóa dòng `users`, đếm lại số dòng giao dịch và số dòng có `bill_id`. Khác với lúc đọc thì cả transaction bị hủy, app đọc lại và quyết định lại. Đã thử câu lệnh này trên Postgres 16 ở máy với hai phiên chồng nhau: có khóa thì một dòng, bỏ khóa thì hai dòng. Test tự động chạy trên PGlite, mỗi lúc một transaction, nên chỉ kiểm phần quyết định lại. Chưa thử trên Neon.

## Lúc khởi động

`lib/db/setup.ts` hỏi một câu SELECT xem các bảng trong `lib/db/schema.sql` đã đủ chưa.

- Đủ: không gửi thêm câu nào.
- Thiếu: chạy cả file `schema.sql` trong một transaction có khóa, nên nhiều instance khởi động cùng lúc không cản nhau.
- Lỗi: lần gọi sau thử lại.

**Lỗi đã sửa.** Bản trước chạy lại toàn bộ câu tạo bảng ở mỗi lần khởi động, trong đó có cặp bỏ rồi thêm ràng buộc `events_name_check`. Hai instance khởi động cùng lúc thì instance sau báo "already exists", và lỗi được giữ lại nên instance đó trả 500 cho tới khi bị tắt. Tái hiện được trên Postgres 16 ở máy, chưa có log để biết bản đang chạy từng gặp hay chưa. Test: `tests/unit/setup.test.ts`.

## Khi cần đổi bảng

Ứng dụng không tự đổi bảng lúc deploy. Cách làm cho lần sau:

1. Chỉ thêm cột cho phép NULL hoặc thêm bảng. Không xóa, không đổi nghĩa cột đang có.
2. Thử trên một nhánh Neon chép từ database thật.
3. Người phụ trách tự chạy câu lệnh, rồi mới deploy code dùng cột mới. Code cũ phải chạy được với bảng mới.
4. Quay lui bằng cách chọn lại bản deploy trước. Không chạy câu lệnh ngược.

**Không thêm tên event mới khi chưa bỏ hẳn đường quay lui về bản trước 25/12/2026.** Bản đó đặt lại danh sách tên event mỗi lần khởi động, nên chỉ cần một dòng có tên lạ là nó không khởi động được. Cần ghi thêm thông tin thì thêm vào `props` của event sẵn có.
