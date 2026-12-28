// ---------- Theme: DÙNG CHUNG bảng màu & font với app "Nhật Ký Giao Dịch" (kiểu Claude) ----------
// (Cùng hex, cùng font Plus Jakarta Sans/JetBrains Mono, cùng thẻ phẳng viền mảnh — để các app
// trong cùng bộ sản phẩm trông đồng nhất. Tên key object giữ nguyên để không phải sửa hàng trăm
// chỗ tham chiếu T.xxx trong file, chỉ đổi Ý NGHĨA/giá trị của vài key cho khớp vai trò mới:
// "sage" từ "hạn mức ngân sách" chuyển thành accent thương hiệu dùng chung (nav đang chọn, link,
// thẻ tín dụng); "olive" vẫn là "trung tính/cảnh báo" nhưng đổi sắc cho khớp tông ấm mới.
//
// QUAN TRỌNG — hỗ trợ Giao diện Sáng/Tối: mọi value bên dưới là CSS custom property
// ("var(--stc-xxx)"), KHÔNG phải hex thẳng. Giá trị hex thật được định nghĩa 2 lần trong khối
// <style> của FontImport (1 lần cho :root = sáng, 1 lần cho :root.dark = tối). Nhờ vậy ~300 chỗ
// `style={{color: T.ink}}` rải khắp file tự đổi màu ngay khi class "dark" đổi trên thẻ <html>,
// không cần sửa từng chỗ, không cần re-render — đúng cơ chế app "Nhật Ký Giao Dịch" đang dùng.)
export const T = {
  page: "var(--stc-page)",
  card: "var(--stc-card)",
  ink: "var(--stc-ink)",
  muted: "var(--stc-muted)",
  border: "var(--stc-border)",
  green: "var(--stc-green)",     // thu nhập / số dương (= --pnl-win của app Nhật Ký Giao Dịch)
  greenSoft: "var(--stc-green-soft)",
  sage: "var(--stc-sage)",       // accent thương hiệu dùng chung (= --accent của app Nhật Ký Giao Dịch)
  sageSoft: "var(--stc-sage-soft)",
  olive: "var(--stc-olive)",     // tiền mặt / cảnh báo trung tính (sắc hổ phách ấm)
  oliveSoft: "var(--stc-olive-soft)",
  rust: "var(--stc-rust)",       // chi tiêu / vượt hạn mức / số âm (= --pnl-loss của app Nhật Ký Giao Dịch)
  rustSoft: "var(--stc-rust-soft)",
  // ---- "Solid" — CỐ Ý KHÔNG đổi theo theme (không định nghĩa lại trong :root.dark bên dưới) ----
  // Dùng riêng cho nền nút/pill ĐẶC (nút gửi form, toggle đang chọn, nhãn trên khối NodeBox...) có
  // chữ trắng cứng đè lên trên. Không thể dùng T.ink/T.green/T.rust thường cho việc này vì 3 màu
  // đó ĐƯỢC THIẾT KẾ để đảo/sáng lên ở chế độ tối (đúng vai trò làm màu CHỮ/icon/biểu đồ), nên nếu
  // lấy làm NỀN sẽ khiến chữ trắng gần như biến mất (nhất là T.ink: gần đen ở sáng -> gần trắng ở
  // tối, nền sẽ cùng tông với chữ trắng đè lên). "Solid" giữ nguyên đúng sắc ở chế độ sáng cho cả
  // 2 theme để chữ trắng luôn đủ tương phản.
  inkSolid: "var(--stc-ink-solid)",
  greenSolid: "var(--stc-green-solid)",
  rustSolid: "var(--stc-rust-solid)",
};

// Bảng hex THẬT theo từng theme, dùng riêng cho biểu đồ recharts (xem comment ở CHART_HEX bên
// dưới, gần OverviewTab/BudgetTab) — recharts đọc fill/stroke như SVG attribute thuần, nên KHÔNG
// dùng var() ở đó (an toàn hơn, giống cách app "Nhật Ký Giao Dịch" cũng làm vậy cho biểu đồ).
export const CHART_COLORS_BY_THEME = {
  light: ["#15803D", "#B45309", "#B91C1C", "#C96442", "#4D7C5F", "#C9A227", "#8A5A44"],
  dark: ["#34E3A0", "#D99A4E", "#FF7A85", "#D97757", "#7FB68F", "#E0C25C", "#C08A6E"],
};

export const CHART_COLORS = CHART_COLORS_BY_THEME.light; // dùng ở những nơi không theo theme (VD avatar admin)

// Hex thật cho các màu đơn lẻ (lưới, trục, viền, tooltip, chữ...) mà recharts vẽ bên trong
// OverviewTab (gồm cả WeekdaySpendingCard render bên trong nó) — nơi DUY NHẤT trong file render
// biểu đồ. Lý do không dùng T.xxx (var()) ở đây: xem comment trên.
export const CHART_HEX = {
  light: { ink: "#1C1B18", green: "#15803D", olive: "#B45309", rust: "#B91C1C", sage: "#C96442", border: "#E7E5E0", muted: "#6B6963" },
  dark: { ink: "#F2EFE9", green: "#34E3A0", olive: "#D99A4E", rust: "#FF7A85", sage: "#D97757", border: "#32302B", muted: "#A6A39B" },
};

export function colorFor(name, index, palette = CHART_COLORS) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h + (index || 0)) % palette.length];
}

// ---------- "Chi tiêu theo thứ trong tuần" — biểu đồ có thể "khoan sâu" (drill-down) ----------
// Bấm vào 1 cột "thứ" -> đổi trục X sang xem theo DANH MỤC của đúng thứ đó.
// Bấm tiếp vào 1 cột danh mục -> đổi trục X sang xem theo CHI TIẾT của đúng danh mục đó.
// 3 bộ lọc (Tháng / Danh mục / Chi tiết) ở trên LUÔN hiển thị dù đang ở mức xem nào — đổi bất
// kỳ bộ lọc nào cũng sẽ tự quay về mức xem "theo thứ" ban đầu (reset phần đã khoan sâu).
// Biểu đồ này CỐ Ý dùng bảng màu TRUNG TÍNH riêng (không dùng xanh lá "thu nhập" hay đỏ "chi
// vượt"/cảnh báo của app) — tránh gây hiểu lầm rằng các cột ở đây mang ý nghĩa tốt/xấu.
export const NEUTRAL_BAR_COLORS_BY_THEME = {
  light: ["#2B2F27", "#454B3E", "#5F6656", "#7A8168", "#959B81", "#B1B6A0", "#CBCDBB"],
  dark: ["#D8D5C9", "#BFBBA9", "#A6A08C", "#8D8870", "#746F57", "#5B5740", "#423F2C"],
};

export const NEUTRAL_BAR_COLORS = NEUTRAL_BAR_COLORS_BY_THEME.light;

export function neutralColorFor(name, index, palette = NEUTRAL_BAR_COLORS) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h + (index || 0)) % palette.length];
}
