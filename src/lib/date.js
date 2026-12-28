export const monthLabel = (ym) => { const [y, m] = ym.split("-"); return `Tháng ${parseInt(m, 10)}/${y}`; };

// TRƯỚC (lỗi): dùng new Date(y, m, 0).toISOString().slice(0,10) — toISOString() quy đổi thời
// điểm "00:00:00 giờ địa phương" sang UTC trước khi cắt chuỗi. Với múi giờ DƯƠNG so với UTC
// (VD Việt Nam, UTC+7), điều này làm NGÀY BỊ LÙI VỀ HÔM TRƯỚC (ngày 31 bị tính nhầm thành 30),
// khiến mọi phép tính "lũy kế tới hết tháng" (Số dư tháng này, Chưa phân bổ, ngày cuối cho phép
// lọc nhật ký, v.v.) VÔ TÌNH BỎ SÓT các khoản ghi đúng vào ngày cuối cùng của tháng — đây chính
// là nguyên nhân KPI "Số dư tháng này" không khớp với "Tiền mặt hiện có" + "Tiền trong tài khoản"
// (2 số này KHÔNG bị giới hạn theo cutoff nên vẫn cộng đủ, còn "Số dư tháng này" thì thiếu).
// SAU (đúng): dùng localISODate() — lấy ngày theo GIỜ ĐỊA PHƯƠNG, khớp với cách todayISO() và
// mọi nơi khác trong app đang tính ngày (xem giải thích chi tiết ở hàm localISODate bên dưới).
export const monthEnd = (ym) => { const [y, m] = ym.split("-").map(Number); return localISODate(new Date(y, m, 0)); };

// Trả về tháng liền TRƯỚC "YYYY-MM" của một tháng "YYYY-MM" cho trước (VD: "2026-09" -> "2026-08").
export function prevMonthOf(ym) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 2, 1); // (m-1) là tháng hiện tại (0-indexed), trừ thêm 1 để lùi về tháng trước
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export const dayLabel = (iso) => { const [y, m, d] = iso.split("-"); return `${parseInt(d, 10)} Thg ${parseInt(m, 10)}, ${y}`; };

// Định dạng ngày ISO ("yyyy-mm-dd", giá trị lưu trong state/DB) sang "dd/mm/yyyy" để HIỂN THỊ —
// dùng thống nhất ở mọi nơi in ra ngày dạng số (nhật ký, lịch sử chuyển đổi ví...), không phụ
// thuộc vào định dạng mặc định mà input[type=date] của từng trình duyệt/hệ điều hành hay dùng
// (có máy mm/dd/yyyy, có máy yyyy-mm-dd, có máy dd/mm/yyyy — không đồng nhất).
export const formatDateVN = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "";
  return `${d}/${m}/${y}`;
};

// Trả về tháng liền SAU "YYYY-MM" của một tháng "YYYY-MM" cho trước (đối xứng với prevMonthOf).
export function nextMonthOf(ym) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m, 1); // m (1-indexed của tháng hiện tại) dùng làm index-0 => chính là tháng sau
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Trả về ngày YYYY-MM-DD theo GIỜ ĐỊA PHƯƠNG (không dùng toISOString() vì nó quy đổi
// sang UTC trước, khiến bất kỳ thời điểm nào trước giờ lệch UTC (VD: ở UTC+7, mọi thời điểm
// trước 7h sáng giờ VN) đều bị lùi về "hôm qua" — đây chính là lỗi ghi 00h05 ngày 9/8 nhưng
// bị tính vào ngày 8/8.
export function pad2(n) { return String(n).padStart(2, "0"); }

export function localISODate(dateLike = new Date()) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export const todayISO = () => localISODate(new Date());

export const currentMonth = () => todayISO().slice(0, 7);

// ---------- Thứ trong tuần (dùng cho biểu đồ "Chi tiêu theo thứ trong tuần" ở tab Tổng quan) ----------
// Thứ tự hiển thị: Thứ 2 -> Chủ nhật, khớp với Date.getDay() (0 = Chủ nhật, 1 = Thứ 2, ..., 6 = Thứ 7).
export const VN_WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

export const VN_WEEKDAY_LABELS = { 1: "Thứ 2", 2: "Thứ 3", 3: "Thứ 4", 4: "Thứ 5", 5: "Thứ 6", 6: "Thứ 7", 0: "Chủ nhật" };

export function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

export const THIS_MONTH = currentMonth();

// Số ngày (có dấu, âm = đã qua) từ HÔM NAY tới một ngày ISO cho trước. Tính bằng cách dựng lại
// 2 mốc Date ở local time rồi lấy hiệu số mili-giây / 86400000 — không dùng "today" string so
// sánh trực tiếp vì cần ra SỐ NGÀY cụ thể để hiển thị đếm ngược, không chỉ biết trước/sau.
export function daysFromToday(dateISO) {
  const today = todayISO();
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = dateISO.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}
