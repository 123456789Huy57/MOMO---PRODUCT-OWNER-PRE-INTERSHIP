/** Everything an API can refuse. The sentence is shown to the user as it is; the code is for logs and tests. */
export const ERRORS = {
  bad_json: [400, 'Dữ liệu gửi lên không đọc được. Bạn thử lại nhé.'],
  too_large: [413, 'Dữ liệu gửi lên quá dài.'],
  bad_amount: [400, 'Số tiền không hợp lệ'],
  bad_items: [400, 'Danh sách khoản chi không hợp lệ'],
  bad_range: [400, 'Khoảng ước lượng không hợp lệ'],
  bad_setup: [400, 'Thiếu thông tin thiết lập'],
  bad_plan: [400, 'Ngân sách hoặc mục tiêu để dành không hợp lệ'],
  bad_text: [400, 'Hãy gõ ít nhất một khoản chi'],
  bad_event: [400, 'Event không có trong danh sách'],
  bad_action: [400, 'Hành động không hợp lệ'],
  no_previous: [409, 'Không có mức của tháng trước để dùng lại'],
  no_consent: [400, 'Cần đồng ý xử lý dữ liệu trước khi bắt đầu'],
  not_set_up: [409, 'Bạn chưa thiết lập tiền tiêu hôm nay cho tháng này'],
  not_eligible: [403, 'Tính năng đang mở cho người dùng có từ 15 giao dịch MoMo trong 30 ngày'],
  not_found: [404, 'Không tìm thấy giao dịch'],
  not_transfer: [400, 'Chỉ khoản chuyển cho người khác mới đánh dấu được'],
  bad_bill: [409, 'Hóa đơn này không còn được giữ tiền: đã trả rồi, hoặc không có trong tháng này'],
  bill_partial: [400, 'Số tiền ít hơn nhiều so với số đã giữ. Bạn chọn đã trả đủ hay còn trả tiếp nhé'],
  bill_linked: [409, 'Khoản này đang nối với một hóa đơn. Bạn bỏ nối trước nhé'],
  not_linkable: [400, 'Khoản này không nối với hóa đơn được'],
  not_reversible: [400, 'Chỉ hoàn tác được khoản bạn tự ghi'],
  too_late: [409, 'Chỉ hoàn tác được khoản ghi trong hôm nay'],
  bad_key: [400, 'Mã gửi lại không đúng dạng'],
  key_reused: [422, 'Mã gửi lại này đã dùng cho một khoản khác'],
  too_many_sets: [429, 'Mạng của bạn đã mở quá nhiều bộ dữ liệu thử hôm nay. Bạn vẫn xem được, mai thử lại nhé.'],
  set_full: [429, 'Bộ dữ liệu thử này đã đầy. Bạn đặt lại dữ liệu demo rồi thử tiếp nhé.'],
  demo_off: [403, 'Công cụ demo đang tắt'],
  unauthorized: [401, 'Không có quyền gọi địa chỉ này'],
  db_down: [503, 'Database chưa trả lời'],
  server_error: [500, 'Máy chủ đang gặp lỗi. Bạn thử lại sau ít phút nhé.'],
} as const satisfies Record<string, readonly [number, string]>;

export type ErrorCode = keyof typeof ERRORS;

export class ApiError extends Error {
  readonly status: number;
  constructor(readonly code: ErrorCode, message: string = ERRORS[code][1]) {
    super(message);
    this.name = 'ApiError';
    this.status = ERRORS[code][0];
  }
}
export function fail(code: ErrorCode, message?: string): never { throw new ApiError(code, message); }
