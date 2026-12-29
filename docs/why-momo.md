# Vì sao tính năng này có lợi cho MoMo

Viết thêm ngày 29/12/2026, có AI hỗ trợ. Không nằm trong bài nộp. Mọi lợi ích dưới đây là giả thuyết, chưa có người dùng thật.

## So với tính năng MoMo đang có

Đọc trên trang giới thiệu của MoMo ngày 29/12/2026, chưa dùng thử từng tính năng trong app. "Không thấy nhắc" nghĩa là không có trên các trang này, không có nghĩa là MoMo chưa làm.

| Việc | MoMo đang giới thiệu | Đề xuất này | Kết luận |
|---|---|---|---|
| Ghi và phân loại giao dịch qua MoMo | Có, tự động ([Quản lý chi tiêu](https://www.momo.vn/quan-ly-chi-tieu)) | Dùng lại dữ liệu đó | Không làm lại |
| Ghi khoản ngoài MoMo bằng một câu | Có, qua chat ([Trợ thủ tài chính](https://www.momo.vn/tro-thu-tai-chinh)) | Ô gõ nhanh | **Trùng.** Nếu làm thật thì gọi phần của MoMo |
| Ngân sách tháng và cảnh báo | Có, báo khi sắp chạm hoặc vượt ngưỡng ([Quản lý chi tiêu](https://www.momo.vn/quan-ly-chi-tieu)) | Dùng chung ngân sách tháng | Nối tiếp |
| Báo cáo tuần, tháng | Có ([Quản lý chi tiêu](https://www.momo.vn/quan-ly-chi-tieu)) | Không làm | Ngoài phạm vi |
| Hôm nay còn được tiêu bao nhiêu | Không thấy nhắc | Có, tính lại mỗi sáng | **Phần mới** |
| Số còn lại ngay sau khi thanh toán | Không thấy nhắc | Có | **Phần mới** |

Cảnh báo của ngân sách tháng tới khi đã gần hết tiền. Con số mỗi ngày tới sớm hơn, lúc còn điều chỉnh được.

## MoMo được gì, mất gì

- **Được: lý do mở app mỗi ngày.** Theo đề bài, tính năng giúp tính trước chi tiêu có tỉ lệ quay lại cao nhất (Lập ngân sách 58%, Giao dịch định kỳ 51%).
- **Được: thêm giao dịch qua MoMo.** Con số chỉ sát khi MoMo thấy khoản chi, nên người dùng có lý do trả qua MoMo thay cho tiền mặt. Giả thuyết này cần đo.
- **Mất: khối lượng thanh toán.** Người nghe theo con số sẽ tiêu ít đi, và có thể bớt dùng Ví Trả Sau. Bài nộp chưa nói tới điểm này. Phần chuyển từ tiền mặt sang MoMo phải lớn hơn phần tiêu bớt thì MoMo mới không thiệt.

## Đo bằng gì

So nhóm có tính năng với nhóm đối chứng đang dùng Lập ngân sách, như kế hoạch A/B trong bài nộp.

| Chỉ số | Công thức | Lấy từ đâu | Ngưỡng |
|---|---|---|---|
| Xem con số từ 3 ngày mỗi tuần [Bài nộp] | Số người có `allowance_card_viewed` trong từ 3 ngày khác nhau của tuần ÷ số người đã thiết lập | `events` | Theo bài nộp |
| **Cuối tháng trong ngân sách** | Số người chi tiêu cả tháng không quá ngân sách trừ để dành ÷ số người có ngân sách từ ngày 5 trở về trước. Dùng **ngân sách đặt đầu tiên** trong tháng, để việc tăng ngân sách giữa chừng không làm đẹp số | `transactions`, `plan_versions`, `weekly_estimates` | Cao hơn nhóm đối chứng. Chưa có số nền nên chưa đặt mức |
| Giới hạn: giá trị thanh toán qua MoMo mỗi người | Tổng `payment` và `paylater` trong 28 ngày ÷ số người trong nhóm, kể cả người không mở tính năng | `transactions` | Đề xuất: thấp hơn nhóm đối chứng quá 2% thì dừng để xem lại |
| Giới hạn: tỉ lệ dùng Ví Trả Sau | Số người có từ một khoản `paylater` ÷ số người trong nhóm, trong 28 ngày | `transactions` | Đề xuất: thấp hơn quá 2% thì dừng để xem lại |
| Giới hạn: thanh toán thành công [Bài nộp] | Số lần thành công ÷ số lần bấm xác nhận | Hệ thống thanh toán | Không giảm quá 0,2 điểm phần trăm |

- Mức 2% là đề xuất, chờ Huy xác nhận. Chưa có số nền để biết nhóm thử cần bao nhiêu người mới thấy được chênh lệch này.
- "Cuối tháng trong ngân sách" chỉ thấy được khoản MoMo biết. Người bỏ ghi tiền mặt trông như tiêu ít. Phải xem kèm tỉ lệ chi tiêu MoMo thấy được (`coverage_share` trong `allowance_explain_opened`).

## Rủi ro lớn nhất

Con số sai làm người dùng mất tin vào cả ví. Rủi ro này đã xảy ra trong prototype: tiền nhà trả ngoài app bị trừ hai lần, và người trả lời đủ câu hỏi Chủ nhật vẫn vượt ngân sách. Cả hai được tìm ra khi rà lại sau bài nộp, xem [`decisions.md`](decisions.md). Vì vậy việc cần làm trước A/B test là cho vài người dùng thử và hỏi: bạn có tin số này không, vì sao.
