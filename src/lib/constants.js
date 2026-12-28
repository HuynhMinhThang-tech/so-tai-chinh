import { Sun, CloudSun, Moon } from "lucide-react";
import { T } from "./theme.js";

// ============================================================
// ĐĂNG NHẬP / ĐĂNG KÝ / PHIÊN ĐĂNG NHẬP (Supabase Auth)
// ------------------------------------------------------------
// - Mật khẩu KHÔNG bao giờ được app tự lưu hay tự băm — toàn bộ việc băm mật khẩu (bcrypt) do
//   chính hệ thống Supabase Auth (GoTrue) đảm nhiệm ở phía server, app chỉ gửi mật khẩu dạng
//   plaintext qua kết nối HTTPS trong đúng 1 lần gọi API — kể cả người có quyền truy cập trực
//   tiếp vào Postgres (bảng auth.users) cũng chỉ nhìn thấy chuỗi hash, không thấy mật khẩu gốc.
// - Phiên đăng nhập: Supabase tự làm mới access token ngầm, nên nếu không tự giới hạn thêm thì
//   người dùng có thể ở trạng thái đăng nhập vô thời hạn. Ta tự lưu mốc thời gian đăng nhập vào
//   localStorage và tự động đăng xuất sau đúng 24 giờ (xem enforceSessionExpiry bên dưới).
// ============================================================
export const SESSION_LOGIN_AT_KEY = "fin_app_login_at";

export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 giờ

export const THEME_STORAGE_KEY = "fin_app_theme"; // "light" | "dark"

export const SIDEBAR_COLLAPSED_KEY = "fin_app_sidebar_collapsed"; // "1" | "0" — trạng thái thu gọn sidebar, riêng của Sidebar

export const SIDEBAR_W_EXPANDED = 256;

export const SIDEBAR_W_COLLAPSED = 72;

// Quy tắc mật khẩu: tối thiểu 8 ký tự, có ít nhất 1 chữ hoa, 1 chữ số, 1 ký tự đặc biệt.
export const PASSWORD_RULE_REGEX = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}$/;

export const PASSWORD_RULE_HINT = "Tối thiểu 8 ký tự, gồm ít nhất 1 chữ HOA, 1 chữ số và 1 ký tự đặc biệt.";

export function isValidPassword(pw) { return PASSWORD_RULE_REGEX.test(pw || ""); }

export function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim()); }

// "Good morning / afternoon / evening" — lấy trực tiếp giờ hệ thống của thiết bị đang mở app.
export function getGreetingPeriod(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return { label: "Good morning", Icon: Sun, color: T.olive };
  if (h >= 12 && h < 18) return { label: "Good afternoon", Icon: CloudSun, color: T.green };
  return { label: "Good evening", Icon: Moon, color: "var(--stc-evening)" };
}

export function displayNameOf(session) {
  return session?.user?.user_metadata?.display_name || session?.user?.email || "bạn";
}

export function detectDevice() {
  if (typeof window === "undefined") return "web";
  const ua = window.navigator?.userAgent || "";
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|IEMobile/i.test(ua);
  const isNarrow = window.innerWidth < 820;
  return isMobileUA || isNarrow ? "app" : "web";
}

// Phân biệt "điện thoại thật" (kể cả khi cài PWA lẫn khi mở tab Safari bình thường trên máy) với
// việc chỉ đang bấm nút chuyển "App" để xem thử giao diện mobile trên trình duyệt máy tính.
// Trên điện thoại thật thì hiển thị full màn hình, không cần khung mockup điện thoại giả nữa.
export function isRealMobileDevice() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator?.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile|IEMobile/i.test(ua);
}

// ---- Kích thước dùng để căn chỉnh 2 cột trong tab "Ghi chép thu chi" (chỉ áp dụng bản web) ----
// Giá trị TẠM dùng cho thẻ "Lịch sử chuyển đổi" trong lúc chưa đo được chiều cao thật (render
// lần đầu) — chiều cao THẬT SỰ sau đó được đo trực tiếp từ DOM (vừa khít 5 dòng), xem WalletTransferHistory.
export const WALLET_HISTORY_FALLBACK_HEIGHT = 200;

// Khoảng cách dọc giữa 2 thẻ trong 1 cột (khớp với class "space-y-4" = 1rem = 16px).
export const COLUMN_GAP = 16;

// Chiều cao TỐI ĐA của danh sách giao dịch trong "Nhật ký" ở bản app — vượt quá chiều cao này thì
// tự cuộn bên trong thẻ, thay vì hiển thị hết và đẩy dài cả trang.
export const MOBILE_JOURNAL_MAX_HEIGHT = 480;

// ---------- Tab 3: Entry log ----------
export const NEW_OPTION = "__new__";
