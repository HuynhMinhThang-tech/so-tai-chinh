import React, { useState, useMemo, useEffect, useLayoutEffect, useCallback, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
  BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList,
} from "recharts";
import {
  Wallet, TrendingUp, TrendingDown, PiggyBank, ChevronDown, ChevronRight,
  Plus, Pencil, Trash2, LayoutGrid, GitBranch, NotebookPen, X, Check,
  Monitor, Smartphone, Target, Eye, EyeOff, Banknote, Landmark, CreditCard, ArrowLeftRight, AlertTriangle, Search, Download, PlusCircle,
  LogOut, Mail, Lock, UserCircle2, Loader2, Sun, CloudSun, Moon,
  Users, ShieldCheck, ShieldOff, MailCheck, PanelLeftClose, PanelLeftOpen,
} from "lucide-react";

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
const T = {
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
const CHART_COLORS_BY_THEME = {
  light: ["#15803D", "#B45309", "#B91C1C", "#C96442", "#4D7C5F", "#C9A227", "#8A5A44"],
  dark: ["#34E3A0", "#D99A4E", "#FF7A85", "#D97757", "#7FB68F", "#E0C25C", "#C08A6E"],
};
const CHART_COLORS = CHART_COLORS_BY_THEME.light; // dùng ở những nơi không theo theme (VD avatar admin)
// Hex thật cho các màu đơn lẻ (lưới, trục, viền, tooltip, chữ...) mà recharts vẽ bên trong
// OverviewTab (gồm cả WeekdaySpendingCard render bên trong nó) — nơi DUY NHẤT trong file render
// biểu đồ. Lý do không dùng T.xxx (var()) ở đây: xem comment trên.
const CHART_HEX = {
  light: { ink: "#1C1B18", green: "#15803D", olive: "#B45309", rust: "#B91C1C", sage: "#C96442", border: "#E7E5E0", muted: "#6B6963" },
  dark: { ink: "#F2EFE9", green: "#34E3A0", olive: "#D99A4E", rust: "#FF7A85", sage: "#D97757", border: "#32302B", muted: "#A6A39B" },
};

const FontImport = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');
    :root {
      --stc-page:#FAF9F5; --stc-card:#FFFFFF; --stc-ink:#1C1B18; --stc-muted:#6B6963;
      --stc-border:#E7E5E0; --stc-green:#15803D; --stc-green-soft:#E7F3EC;
      --stc-sage:#C96442; --stc-sage-soft:#F6E7E1; --stc-olive:#B45309; --stc-olive-soft:#FBF0DE;
      --stc-rust:#B91C1C; --stc-rust-soft:#FBEAEA; --stc-evening:#3E4C6B;
      --stc-sidebar-w: 256px;
      /* Không định nghĩa lại trong :root.dark bên dưới -> luôn giữ nguyên giá trị này ở cả 2 theme */
      --stc-ink-solid:#1C1B18; --stc-green-solid:#15803D; --stc-rust-solid:#B91C1C;
    }
    :root.dark {
      --stc-page:#181715; --stc-card:#22211E; --stc-ink:#F2EFE9; --stc-muted:#A6A39B;
      --stc-border:#32302B; --stc-green:#34E3A0; --stc-green-soft:rgba(52,227,160,0.16);
      --stc-sage:#D97757; --stc-sage-soft:rgba(217,119,87,0.16); --stc-olive:#D99A4E;
      --stc-olive-soft:rgba(217,154,78,0.16); --stc-rust:#FF7A85; --stc-rust-soft:rgba(255,122,133,0.16);
      --stc-evening:#8B9BD6;
    }
    .ff-serif { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .ff-sans { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .ff-mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    /* Tailwind "bg-white" là class cố định (hex trắng thẳng, không qua T/var) — đè lại bằng
       var(--stc-card) để mọi thẻ card (và NodeBox trong Trực quan dòng tiền) đổi đúng nền theo
       Giao diện Sáng/Tối, tránh chữ var(--stc-ink) gần trắng bị "mất tích" trên nền trắng cứng. */
    .bg-white { background-color: var(--stc-card) !important; }
    .rounded-2xl.bg-white { border: 1px solid ${T.border}; box-shadow: none; border-radius: 12px !important; }
    .rounded-xl { border-radius: 8px !important; }
    /* Nền giờ sáng hơn (kem ấm thay vì ô-liu đậm) nên nhích đậm chữ lên 1 chút cho dễ đọc —
       chỉ ảnh hưởng chữ KHÔNG có class font-weight riêng (font-medium/semibold/bold vẫn giữ
       nguyên như cũ vì class trên chính thẻ luôn thắng giá trị kế thừa từ body). */
    body { font-weight: 500; }
    /* ---- PWA trên iPhone: khi mở từ màn hình chính (standalone), chặn hiệu ứng
       cuộn nẩy (rubber-banding) làm lộ khoảng trắng phía sau, và chặn zoom 2 ngón tay ngoài ý muốn ---- */
    html, body {
      height: 100%;
      margin: 0;
      background: ${T.card};
      overscroll-behavior: none;
      touch-action: pan-x pan-y;
    }
  `}</style>
);

// ---------- Helpers ----------
const fmt = (n) => (n || 0).toLocaleString("vi-VN") + " đ";
const HIDDEN_MASK = "******";
const mfmt = (n, hidden) => (hidden ? HIDDEN_MASK : fmt(n));
const mShort = (v, hidden) => (hidden ? "***" : shortMoney(v));
const shortMoney = (v) => {
  if (!v) return "0";
  if (v >= 1000000) { const n = v / 1000000; return `${Number.isInteger(n) ? n : n.toFixed(1)}tr`; }
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return `${v}`;
};
const niceMax = (max) => {
  if (max <= 0) return 0;
  const padded = max * 1.25;
  const magnitude = Math.pow(10, Math.floor(Math.log10(padded)) - 1);
  return Math.ceil(padded / magnitude) * magnitude;
};
const monthLabel = (ym) => { const [y, m] = ym.split("-"); return `Tháng ${parseInt(m, 10)}/${y}`; };
// TRƯỚC (lỗi): dùng new Date(y, m, 0).toISOString().slice(0,10) — toISOString() quy đổi thời
// điểm "00:00:00 giờ địa phương" sang UTC trước khi cắt chuỗi. Với múi giờ DƯƠNG so với UTC
// (VD Việt Nam, UTC+7), điều này làm NGÀY BỊ LÙI VỀ HÔM TRƯỚC (ngày 31 bị tính nhầm thành 30),
// khiến mọi phép tính "lũy kế tới hết tháng" (Số dư tháng này, Chưa phân bổ, ngày cuối cho phép
// lọc nhật ký, v.v.) VÔ TÌNH BỎ SÓT các khoản ghi đúng vào ngày cuối cùng của tháng — đây chính
// là nguyên nhân KPI "Số dư tháng này" không khớp với "Tiền mặt hiện có" + "Tiền trong tài khoản"
// (2 số này KHÔNG bị giới hạn theo cutoff nên vẫn cộng đủ, còn "Số dư tháng này" thì thiếu).
// SAU (đúng): dùng localISODate() — lấy ngày theo GIỜ ĐỊA PHƯƠNG, khớp với cách todayISO() và
// mọi nơi khác trong app đang tính ngày (xem giải thích chi tiết ở hàm localISODate bên dưới).
const monthEnd = (ym) => { const [y, m] = ym.split("-").map(Number); return localISODate(new Date(y, m, 0)); };
// Trả về tháng liền TRƯỚC "YYYY-MM" của một tháng "YYYY-MM" cho trước (VD: "2026-09" -> "2026-08").
function prevMonthOf(ym) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 2, 1); // (m-1) là tháng hiện tại (0-indexed), trừ thêm 1 để lùi về tháng trước
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
// Số dư LŨY KẾ (tổng thu - tổng chi, cộng dồn MỌI giao dịch từ trước tới nay) tính đến hết một
// ngày cắt (cutoffDate, dạng "YYYY-MM-DD") cho trước. Dùng để lấy "số dư cuối tháng trước" — tức
// là số tiền còn lại ("carry-over") sẽ được mang sang tháng sau, mà KHÔNG ghi thành một giao dịch
// thật nào cả (chỉ là con số suy ra từ các giao dịch đã có).
// LƯU Ý: bỏ qua giao dịch paymentMethod==="credit" — thẻ tín dụng là TIỀN VAY (nợ), không phải
// tiền thật đã rời ví/tài khoản, nên không được tính vào số dư tiền thật này (khớp với
// walletBalances, vốn cũng loại trừ y hệt). Việc này đảm bảo "cơ chế cũ" (thu/chi tiền thật)
// vận hành đúng như khi CHƯA CÓ thẻ tín dụng — thẻ tín dụng có vũ trụ tính toán riêng ở tab
// "Thẻ tín dụng" (xem getCreditCardStatus/computeCreditDebt), không trộn lẫn vào đây.
function computeCumulativeBalanceUpTo(transactions, cutoffDate) {
  return transactions.reduce((sum, t) => {
    if (t.date > cutoffDate) return sum;
    if (t.paymentMethod === "credit") return sum;
    return sum + (t.type === "income" ? t.amount : -t.amount);
  }, 0);
}
const dayLabel = (iso) => { const [y, m, d] = iso.split("-"); return `${parseInt(d, 10)} Thg ${parseInt(m, 10)}, ${y}`; };
// Định dạng ngày ISO ("yyyy-mm-dd", giá trị lưu trong state/DB) sang "dd/mm/yyyy" để HIỂN THỊ —
// dùng thống nhất ở mọi nơi in ra ngày dạng số (nhật ký, lịch sử chuyển đổi ví...), không phụ
// thuộc vào định dạng mặc định mà input[type=date] của từng trình duyệt/hệ điều hành hay dùng
// (có máy mm/dd/yyyy, có máy yyyy-mm-dd, có máy dd/mm/yyyy — không đồng nhất).
const formatDateVN = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-");
  if (!y || !m || !d) return "";
  return `${d}/${m}/${y}`;
};
// Trả về tháng liền SAU "YYYY-MM" của một tháng "YYYY-MM" cho trước (đối xứng với prevMonthOf).
function nextMonthOf(ym) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m, 1); // m (1-indexed của tháng hiện tại) dùng làm index-0 => chính là tháng sau
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// ============================================================
// THẺ TÍN DỤNG — SỔ CÁI riêng (fin_credit_card_ledger) + dư nợ LŨY KẾ THẬT
// ------------------------------------------------------------
// Bản cũ coi hạn mức là "reset mỗi kỳ sao kê", giả định ngầm người dùng luôn trả hết nợ kỳ
// trước ở NGOÀI app. Bản này bỏ giả định đó: thẻ tín dụng có SỔ CÁI riêng, gồm 3 loại bản ghi
// người dùng tự nhập (độc lập hoàn toàn với ngân sách YNAB — xem khối "CƠ CHẾ CHƯA PHÂN BỔ"
// bên dưới, không đụng gì tới nó):
//   - "payment"    (Trả nợ)    : rút tiền THẬT từ ví cash/bank để trả cho thẻ — GIẢM dư nợ.
//   - "cashback"   (Hoàn tiền) : ngân hàng hoàn lại 1 khoản (nhập tay, không cố định %) — GIẢM
//                                dư nợ, KHÔNG cộng tiền vào ví (không phải tiền mặt về túi).
//   - "adjustment" (Điều chỉnh): gõ tay +/- để đối soát cho khớp với số dư nợ thật trên app
//                                ngân hàng (phí, lãi, làm tròn mà app không tự tính được).
// "Dư nợ hiện tại" (tổng, LŨY KẾ, không còn reset về 0 mỗi kỳ) =
//     Tổng đã quẹt thẻ (mọi thời điểm) − Tổng đã trả nợ − Tổng hoàn tiền ± Tổng điều chỉnh
// Nhờ vậy: hoàn tiền/trả nợ ở kỳ này sẽ tự động làm TĂNG "Hạn mức còn lại" ở các kỳ SAU luôn
// (không bị "quên" khi sang kỳ mới), và giao dịch "quẹt thẻ" gốc (fin_transactions,
// paymentMethod=credit) vẫn giữ nguyên không đổi — chỉ bổ sung sổ cái mới bên cạnh nó.
// Khái niệm "kỳ sao kê" (closingDay/graceDays) vẫn giữ để tính "Dư nợ cuối kỳ" (phần đã chốt,
// có hạn trả rõ ràng) tách riêng khỏi "Phát sinh kỳ này" (chưa tới hạn) — giống cách app ngân
// hàng thật hiển thị.
// ============================================================

// Ngày chốt sao kê (đã CLAMP theo số ngày thực có của tháng đó, phòng khi closingDay > số ngày
// trong tháng, VD closingDay=30 nhưng tháng 2 chỉ có 28 ngày) của tháng "YYYY-MM" cho trước.
function creditClosingDateOf(ym, closingDay) {
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  return localISODate(new Date(y, m - 1, Math.min(closingDay, daysInMonth)));
}
// Kỳ sao kê (cycle) CHỨA một ngày ISO cho trước — trả về ngày bắt đầu kỳ và ngày chốt kỳ đó.
// Nếu dateISO rơi đúng vào ngày chốt, nó thuộc kỳ SẮP chốt hôm đó (không phải kỳ mới bắt đầu).
function creditCycleForDate(dateISO, closingDay) {
  const ym = dateISO.slice(0, 7);
  const thisClose = creditClosingDateOf(ym, closingDay);
  const closingDate = dateISO <= thisClose ? thisClose : creditClosingDateOf(nextMonthOf(ym), closingDay);
  const prevClose = creditClosingDateOf(prevMonthOf(closingDate.slice(0, 7)), closingDay);
  const [py, pm, pd] = prevClose.split("-").map(Number);
  const cycleStart = localISODate(new Date(py, pm - 1, pd + 1));
  return { cycleStart, closingDate };
}
// Tổng tiền đã QUẸT THẺ (fin_transactions, type=expense, paymentMethod=credit) tính ĐẾN HẾT
// ngày `today`, có thể loại trừ 1 giao dịch theo id (dùng khi đang SỬA chính giao dịch đó, để
// không tự cộng trùng nó vào tổng khi kiểm tra hạn mức).
function creditChargesUpTo(transactions, today, excludeId) {
  return transactions
    .filter((t) => t.id !== excludeId && t.paymentMethod === "credit" && t.type === "expense" && t.date <= today)
    .reduce((s, t) => s + t.amount, 0);
}
// Hiệu ứng của SỔ CÁI thẻ tín dụng (fin_credit_card_ledger) tính đến hết ngày `today`:
// "payment"/"cashback" luôn làm GIẢM dư nợ; "adjustment" mang dấu riêng do người dùng tự chọn
// lúc nhập (dương = tăng dư nợ, âm = giảm dư nợ) nên cộng thẳng, không đảo dấu.
function creditLedgerEffectUpTo(ledger, today) {
  let reduce = 0;
  let adjust = 0;
  (ledger || []).forEach((e) => {
    if (e.date > today) return;
    if (e.type === "payment" || e.type === "cashback") reduce += e.amount;
    else if (e.type === "adjustment") adjust += e.amount;
  });
  return { reduce, adjust };
}
// Dư nợ thẻ tín dụng LŨY KẾ THẬT (không reset theo kỳ sao kê) tính đến hết ngày `today`.
function computeCreditDebt(transactions, ledger, today, excludeId) {
  const charged = creditChargesUpTo(transactions, today, excludeId);
  const { reduce, adjust } = creditLedgerEffectUpTo(ledger, today);
  return charged - reduce + adjust;
}

// Tổng hợp trạng thái thẻ tín dụng để hiển thị ở tab "Thẻ tín dụng", tính theo mốc "today"
// (dạng ISO). settings = { limit, closingDay, graceDays }. ledger = mảng fin_credit_card_ledger
// đã map (xem mapCreditLedgerRow). Trả về null nếu chưa có settings.
function getCreditCardStatus(transactions, settings, today, ledger) {
  if (!settings) return null;
  const { closingDay, graceDays, limit } = settings;
  const cur = creditCycleForDate(today, closingDay);
  // "Phát sinh kỳ này" = đã quẹt thẻ trong đúng kỳ đang mở (chưa chốt sao kê, nên chưa có hạn trả).
  const spendThisCycle = transactions
    .filter((t) => t.paymentMethod === "credit" && t.type === "expense" && t.date >= cur.cycleStart && t.date <= today)
    .reduce((s, t) => s + t.amount, 0);
  // "Dư nợ hiện tại" = tổng dư nợ lũy kế thật (xem computeCreditDebt) — không reset mỗi kỳ, nên
  // trả nợ/hoàn tiền ở kỳ này tự động "mang theo" sang các kỳ sau.
  const totalDebt = computeCreditDebt(transactions, ledger, today, null);
  // ---- CƠ CHẾ HOÀN TIỀN (cashback) ----
  // Hoàn tiền KHÔNG phải khoản "trả bớt nợ ngay" mà là TIỀN CÓ TRONG THẺ, đi vào từ ngày hoàn tiền:
  //  (1) Từ ngày hoàn tiền: hạn mức khả dụng tăng thêm đúng bằng số hoàn (có thể vượt hạn mức, VD
  //      30tr + 100k = 30tr100k) — điều này đã đúng sẵn vì totalDebt ở trên đã trừ hoàn tiền.
  //  (2) Hoàn tiền có ngày thuộc KỲ ĐANG MỞ (chưa chốt sao kê) = "hoàn tiền chờ trừ nợ" (pendingCredit):
  //      CHƯA trừ vào dư nợ cuối kỳ. Đến khi chốt sao kê (qua ngày chốt, kỳ đó thành kỳ đã chốt) thì
  //      nó TỰ ĐỘNG trừ vào dư nợ cuối kỳ → số phải trả giảm đúng bằng số hoàn tiền.
  //  Vì vậy ngày hoàn tiền người dùng nhập quyết định nó thuộc kỳ nào (VD chốt ngày 16, hoàn tiền
  //  ghi nhận ngày 17 thì thuộc kỳ mới và sẽ được trừ ở lần chốt kế tiếp).
  const pendingCredit = (ledger || [])
    .filter((e) => e.type === "cashback" && e.date >= cur.cycleStart && e.date <= today)
    .reduce((s, e) => s + e.amount, 0);
  // "Dư nợ cuối kỳ" (đã chốt, có hạn trả) = phần dư nợ KHÔNG thuộc kỳ đang mở — suy ra bằng cách
  // lấy TỔNG dư nợ trừ đi phần phát sinh trong kỳ đang mở, rồi CỘNG LẠI hoàn tiền chờ trừ nợ (vì
  // totalDebt đã trừ nó rồi nhưng nó chưa được phép trừ vào dư nợ chốt). Không bao giờ âm: nếu tiền
  // hoàn nhiều hơn dư nợ chốt thì phần dư vẫn nằm trong hạn mức và tự trừ tiếp ở các kỳ sau.
  const closedDebtRaw = totalDebt - spendThisCycle + pendingCredit;
  const closedDebt = Math.max(0, closedDebtRaw);
  // Tổng quẹt thẻ thuộc kỳ ĐÃ CHỐT mà chưa thanh toán (danh sách "cần thanh toán" ở panel Chức năng
  // thẻ). Chênh lệch giữa nó và dư nợ cuối kỳ chính là TIỀN HOÀN KHẢ DỤNG để trừ khi thanh toán.
  const unpaidClosed = transactions
    .filter((t) => t.paymentMethod === "credit" && t.type === "expense" && !t.creditPaid && t.date < cur.cycleStart)
    .reduce((s, t) => s + (t.amount - (t.creditPaidAmount || 0)), 0);
  const refundAvailable = Math.min(unpaidClosed, Math.max(0, unpaidClosed - closedDebtRaw));
  // Ngày cuối cùng của kỳ TRƯỚC kỳ hiện tại = ngay trước ngày bắt đầu kỳ hiện tại.
  const [cy, cm, cd] = cur.cycleStart.split("-").map(Number);
  const prevCloseEnd = localISODate(new Date(cy, cm - 1, cd - 1));
  const prevCycle = creditCycleForDate(prevCloseEnd, closingDay);
  const [dy, dm, dd] = prevCloseEnd.split("-").map(Number);
  const dueDate = localISODate(new Date(dy, dm - 1, dd + graceDays));
  // Hoàn tiền có ngày nằm trong kỳ VỪA CHỐT (đã được trừ vào dư nợ cuối kỳ ở lần chốt gần nhất).
  const refundApplied = (ledger || [])
    .filter((e) => e.type === "cashback" && e.date >= prevCycle.cycleStart && e.date <= prevCloseEnd)
    .reduce((s, e) => s + e.amount, 0);
  return {
    refundAvailable,
    unpaidClosed,
    current: {
      start: cur.cycleStart,
      closingDate: cur.closingDate,
      spendThisCycle,
      pendingCredit,
      limit,
      totalDebt,
      // "Hạn mức còn lại" tính theo TỔNG dư nợ (không chỉ riêng kỳ này) — khớp đúng cách hạn
      // mức khả dụng của thẻ tín dụng thật hoạt động ngoài đời.
      available: limit != null ? limit - totalDebt : null,
    },
    lastClosed: {
      start: prevCycle.cycleStart,
      end: prevCloseEnd,
      amount: closedDebt,
      refundApplied,
      dueDate,
      overdue: closedDebt > 0 && today > dueDate,
    },
  };
}

// ============================================================
// CƠ CHẾ "CHƯA PHÂN BỔ" LŨY KẾ (kiểu YNAB — "Ready to Assign")
// ------------------------------------------------------------
// PHIÊN BẢN 1 (cũ hơn — theo NGÂN SÁCH ĐÃ LẬP của mọi tháng):
//     Chưa phân bổ(N) = Tổng thu nhập lũy kế − Tổng NGÂN SÁCH ĐÃ LẬP lũy kế (mọi tháng)
//   => Một khi đã lập hạn mức cho 1 danh mục, số tiền đó coi như "có chủ" VĨNH VIỄN — dù
//      tháng đó tiêu không hết, phần dư vẫn bị khoá cứng vào đúng danh mục/tháng cũ, không
//      bao giờ quay lại pool "Chưa phân bổ" để dùng cho việc khác nữa.
//
// PHIÊN BẢN 2 (MỚI — đúng tinh thần YNAB hơn, nhưng ĐƠN GIẢN HÓA phần carry-over):
//   YNAB "chuẩn" giữ số dư còn lại gắn liền với TỪNG danh mục qua các tháng. Ở đây ta làm
//   đơn giản hơn theo đúng ý bạn: KHÔNG giữ số dư gắn với danh mục cũ (vì mỗi tháng có thể
//   cần chi cho việc khác), mà gom hết phần CHƯA TIÊU của các tháng đã qua trả THẲNG về
//   pool "Chưa phân bổ" chung, sẵn sàng gán lại cho BẤT KỲ danh mục nào ở tháng hiện tại.
//
//   Quy tắc: một tháng chỉ coi là "đã đóng sổ" khi nó là tháng TRƯỚC tháng đang xem.
//   - Với các tháng ĐÃ ĐÓNG SỔ (m < tháng đang xem): dùng đúng số ĐÃ CHI THỰC TẾ (không phải
//     số đã lập ngân sách) để trừ vào pool — nên phần lập nhiều mà chưa xài hết sẽ tự động
//     "tan ra", quay lại Chưa phân bổ (nếu tiêu VƯỢT ngân sách thì ngược lại, pool bị trừ
//     nhiều hơn — đúng bản chất, vì tiền đó đã thực sự mất đi).
//   - Với THÁNG ĐANG XEM (tháng vẫn "mở", còn có thể tiếp tục chi trong tháng): vẫn dùng số
//     NGÂN SÁCH ĐÃ LẬP (không phải đã chi) — vì tháng chưa kết thúc, tiền đã gán coi như vẫn
//     đang "giữ chỗ" cho danh mục đó, CHƯA đến lúc hoàn trả về pool.
//
//     Chưa phân bổ(N) =  Thu nhập lũy kế tới hết tháng N
//                       − Tổng ĐÃ CHI THỰC TẾ của các tháng TRƯỚC tháng N
//                       − Ngân sách ĐÃ LẬP của riêng tháng N
//
//   Hệ quả (đúng như bạn kỳ vọng): ngay đầu một tháng mới, TRƯỚC KHI lập ngân sách gì cho
//   tháng đó, "Chưa phân bổ" sẽ bằng CHÍNH XÁC số dư thực tế đang có trong ví (tiền mặt +
//   tài khoản) tính tới lúc đó — vì lúc này mọi khoản dư của các tháng trước đều đã "được
//   thả tự do" trở lại, không còn khoản nào bị khoá cứng vào danh mục cũ nữa.
//
//   THẺ TÍN DỤNG: giao dịch paymentMethod==="credit" PHẦN CHƯA THANH TOÁN KHÔNG được tính vào
//   "ĐÃ CHI THỰC TẾ" ở đây — vì đó là tiền VAY (nợ), chưa phải tiền thật rời khỏi ví/tài khoản,
//   nên quẹt thẻ không được phép tự động trừ vào pool "Chưa phân bổ" (nếu không, dùng thẻ cho chi
//   tiêu sinh hoạt sẽ làm "Chưa phân bổ"/"Tổng chi tiêu" sai lệch so với tiền thật đang có). Thẻ
//   tín dụng có cơ chế riêng hoàn toàn tách biệt ở tab "Thẻ tín dụng" (dư nợ, hạn mức, khả năng
//   thanh toán), KHÔNG phụ thuộc vào logic này.
//   PHẦN ĐÃ THANH TOÁN (creditPaidAmount — xem payCreditTransactions) thì tính vào "ĐÃ CHI THỰC
//   TẾ"/ngân sách của đúng danh mục gốc (ví dụ "Di chuyển · Xăng xe") NGAY LẬP TỨC khi vừa trả,
//   KHÔNG cần đợi trả đủ 100% mới tính — trả một phần (ví dụ 500k/1.5tr) thì 500k đó coi như
//   CHI THẬT ngay, còn 1tr còn lại vẫn là nợ thẻ tín dụng. Dùng hàm budgetAmountOf() bên dưới để
//   lấy đúng số tiền "đã tính là chi thật" của 1 giao dịch (toàn bộ amount nếu không phải thẻ tín
//   dụng, hoặc creditPaidAmount nếu là thẻ tín dụng). Khi đã trả đủ 100% (creditPaid=true) thì
//   budgetAmountOf = amount, giống hệt một khoản Chuyển khoản bình thường — khớp với nhãn hiển thị
//   ở Nhật ký giao dịch đổi thành "Chuyển khoản" lúc đó.
// ============================================================
function budgetAmountOf(t) {
  if (t.type !== "expense") return t.amount;
  if (t.paymentMethod !== "credit") return t.amount;
  return Math.min(t.creditPaidAmount || 0, t.amount);
}
// Tiền hoàn đã được cấn trừ khi thanh toán thẻ: ngân sách ghi "Đã chi" đủ số quẹt, nhưng tiền thật
// chuyển đi ít hơn đúng phần này. Phần đó vẫn nằm trong tài khoản nên trả về "Chưa phân bổ" (không
// vào danh mục nào). Đọc từ ghi chú "(trừ hoàn tiền X đ)" do buildCreditPaymentNote tạo ra.
function refundUsedUpTo(ledger, cutoffDate) {
  return (ledger || []).reduce((sum, e) => {
    if (e.type !== "payment" || e.date > cutoffDate) return sum;
    const m = (e.note || "").match(/\(trừ hoàn tiền ([\d.,\s]+)đ\)/);
    return m ? sum + Number(m[1].replace(/\D/g, "")) : sum;
  }, 0);
}
function computeCumulativeUnallocated(transactions, budgets, month, ledger) {
  const monthStart = `${month}-01`;
  const monthEndCutoff = monthEnd(month); // "YYYY-MM-DD" cuối tháng đang xem

  // Tổng thu nhập từ trước tới hết tháng đang xem
  const cumulativeIncome = transactions.reduce(
    (s, t) => (t.type === "income" && t.date <= monthEndCutoff ? s + t.amount : s),
    0
  );
  // Tổng ĐÃ CHI THỰC TẾ của các tháng TRƯỚC tháng đang xem (các tháng đã "đóng sổ") — dùng
  // số thực chi, KHÔNG dùng số đã lập ngân sách, để phần lập dư không tiêu hết tự trả về pool.
  // Thẻ tín dụng CHƯA thanh toán vẫn bị loại trừ; ĐÃ thanh toán thì tính như chi tiêu thật
  // (xem khối comment ở trên).
  const spentBeforeThisMonth = transactions.reduce(
    (s, t) => (t.type === "expense" && t.date < monthStart ? s + budgetAmountOf(t) : s),
    0
  );
  // Ngân sách đã lập CHO ĐÚNG tháng đang xem (tháng này vẫn đang "mở" nên vẫn coi là giữ chỗ)
  const currentMonthBudgeted = Object.values((budgets[month] || {}).categories || {}).reduce(
    (s, v) => s + v,
    0
  );
  return cumulativeIncome + refundUsedUpTo(ledger, monthEndCutoff) - spentBeforeThisMonth - currentMonthBudgeted;
}

// Tính vị trí nhãn % cho biểu đồ pie/donut. Nhãn được xếp thành 2 cột thẳng (trái/phải) nằm NGOÀI
// vòng tròn, cách nhau tối thiểu 1 dòng chữ nên không đè lên nhau hay đè lên biểu đồ, kể cả khi
// nhiều lát rất nhỏ nằm sát nhau.
const RADIAN = Math.PI / 180;
function buildPieLabelPositions(data, cx, cy, outerRadius) {
  const total = data.reduce((s, d) => s + (d.value || 0), 0) || 1;
  let acc = 0;
  const items = data.map((d) => {
    const midFrac = (acc + d.value / 2) / total;
    acc += d.value;
    const midAngle = 90 - midFrac * 360; // khớp với startAngle=90 / endAngle=-270 (theo chiều kim đồng hồ, bắt đầu từ 12 giờ)
    const cos = Math.cos(-midAngle * RADIAN);
    const sin = Math.sin(-midAngle * RADIAN);
    const side = cos >= 0 ? "right" : "left";
    return {
      ...d, side,
      anchorX: cx + outerRadius * cos,
      anchorY: cy + outerRadius * sin,
      elbowX: cx + (outerRadius + 10) * cos,
      elbowY: cy + (outerRadius + 10) * sin,
      x: cx + (side === "right" ? 1 : -1) * (outerRadius + 30),
      y: cy + (outerRadius + 14) * sin,
    };
  });
  const top = 8;
  const bottom = cy * 2 - 8; // cy nằm giữa khung biểu đồ
  ["left", "right"].forEach((side) => {
    const group = items.filter((it) => it.side === side).sort((a, b) => a.y - b.y);
    const gap = Math.min(16, (bottom - top) / Math.max(group.length - 1, 1));
    // Lượt 1: đẩy xuống cho đủ khoảng cách. Lượt 2: nếu tràn đáy thì đẩy ngược lên.
    group.forEach((it, i) => { it.y = Math.max(it.y, i ? group[i - 1].y + gap : top); });
    for (let i = group.length - 1; i >= 0; i--) {
      group[i].y = Math.min(group[i].y, i === group.length - 1 ? bottom : group[i + 1].y - gap);
    }
  });
  return items;
}
// Trả về ngày YYYY-MM-DD theo GIỜ ĐỊA PHƯƠNG (không dùng toISOString() vì nó quy đổi
// sang UTC trước, khiến bất kỳ thời điểm nào trước giờ lệch UTC (VD: ở UTC+7, mọi thời điểm
// trước 7h sáng giờ VN) đều bị lùi về "hôm qua" — đây chính là lỗi ghi 00h05 ngày 9/8 nhưng
// bị tính vào ngày 8/8.
function pad2(n) { return String(n).padStart(2, "0"); }
function localISODate(dateLike = new Date()) {
  const d = dateLike instanceof Date ? dateLike : new Date(dateLike);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}
const todayISO = () => localISODate(new Date());
const currentMonth = () => todayISO().slice(0, 7);
function colorFor(name, index, palette = CHART_COLORS) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h + (index || 0)) % palette.length];
}
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------- Thứ trong tuần (dùng cho biểu đồ "Chi tiêu theo thứ trong tuần" ở tab Tổng quan) ----------
// Thứ tự hiển thị: Thứ 2 -> Chủ nhật, khớp với Date.getDay() (0 = Chủ nhật, 1 = Thứ 2, ..., 6 = Thứ 7).
const VN_WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
const VN_WEEKDAY_LABELS = { 1: "Thứ 2", 2: "Thứ 3", 3: "Thứ 4", 4: "Thứ 5", 5: "Thứ 6", 6: "Thứ 7", 0: "Chủ nhật" };
function weekdayOf(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(y, m - 1, d).getDay();
}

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
const SESSION_LOGIN_AT_KEY = "fin_app_login_at";
const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000; // 24 giờ
const THEME_STORAGE_KEY = "fin_app_theme"; // "light" | "dark"
const SIDEBAR_COLLAPSED_KEY = "fin_app_sidebar_collapsed"; // "1" | "0" — trạng thái thu gọn sidebar, riêng của Sidebar
const SIDEBAR_W_EXPANDED = 256;
const SIDEBAR_W_COLLAPSED = 72;

// Quy tắc mật khẩu: tối thiểu 8 ký tự, có ít nhất 1 chữ hoa, 1 chữ số, 1 ký tự đặc biệt.
const PASSWORD_RULE_REGEX = /^(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,}$/;
const PASSWORD_RULE_HINT = "Tối thiểu 8 ký tự, gồm ít nhất 1 chữ HOA, 1 chữ số và 1 ký tự đặc biệt.";
function isValidPassword(pw) { return PASSWORD_RULE_REGEX.test(pw || ""); }
function isValidEmail(email) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || "").trim()); }

// "Good morning / afternoon / evening" — lấy trực tiếp giờ hệ thống của thiết bị đang mở app.
function getGreetingPeriod(date = new Date()) {
  const h = date.getHours();
  if (h >= 5 && h < 12) return { label: "Good morning", Icon: Sun, color: T.olive };
  if (h >= 12 && h < 18) return { label: "Good afternoon", Icon: CloudSun, color: T.green };
  return { label: "Good evening", Icon: Moon, color: "var(--stc-evening)" };
}
function displayNameOf(session) {
  return session?.user?.user_metadata?.display_name || session?.user?.email || "bạn";
}

// ---------- Xuất file CSV (mở được bằng Excel / Google Sheets để tự phân tích) ----------
// Không cần cài thêm thư viện nào (không dùng xlsx) — chỉ dựng 1 chuỗi CSV thuần rồi tải về
// bằng Blob, cách này chạy được trên mọi trình duyệt, kể cả trên "app" (mobile).
function csvEscape(value) {
  const s = value === null || value === undefined ? "" : String(value);
  // Nếu ô có dấu phẩy, dấu ngoặc kép, hoặc xuống dòng thì phải bọc trong "..." và nhân đôi dấu " bên trong.
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}
function downloadCsv(filename, headerRow, dataRows) {
  const lines = [headerRow, ...dataRows].map((row) => row.map(csvEscape).join(","));
  // Thêm BOM (\uFEFF) ở đầu file để Excel nhận đúng bảng mã UTF-8 — nếu không, tiếng Việt có
  // dấu (VD: "Ăn uống") sẽ bị hiển thị sai ký tự khi mở file bằng Excel trên Windows.
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function detectDevice() {
  if (typeof window === "undefined") return "web";
  const ua = window.navigator?.userAgent || "";
  const isMobileUA = /Android|iPhone|iPad|iPod|Mobile|IEMobile/i.test(ua);
  const isNarrow = window.innerWidth < 820;
  return isMobileUA || isNarrow ? "app" : "web";
}

// Phân biệt "điện thoại thật" (kể cả khi cài PWA lẫn khi mở tab Safari bình thường trên máy) với
// việc chỉ đang bấm nút chuyển "App" để xem thử giao diện mobile trên trình duyệt máy tính.
// Trên điện thoại thật thì hiển thị full màn hình, không cần khung mockup điện thoại giả nữa.
function isRealMobileDevice() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator?.userAgent || "";
  return /Android|iPhone|iPad|iPod|Mobile|IEMobile/i.test(ua);
}

const THIS_MONTH = currentMonth();

// ---- Kích thước dùng để căn chỉnh 2 cột trong tab "Ghi chép thu chi" (chỉ áp dụng bản web) ----
// Giá trị TẠM dùng cho thẻ "Lịch sử chuyển đổi" trong lúc chưa đo được chiều cao thật (render
// lần đầu) — chiều cao THẬT SỰ sau đó được đo trực tiếp từ DOM (vừa khít 5 dòng), xem WalletTransferHistory.
const WALLET_HISTORY_FALLBACK_HEIGHT = 200;
// Khoảng cách dọc giữa 2 thẻ trong 1 cột (khớp với class "space-y-4" = 1rem = 16px).
const COLUMN_GAP = 16;
// Chiều cao TỐI ĐA của danh sách giao dịch trong "Nhật ký" ở bản app — vượt quá chiều cao này thì
// tự cuộn bên trong thẻ, thay vì hiển thị hết và đẩy dài cả trang.
const MOBILE_JOURNAL_MAX_HEIGHT = 480;

// ---------- Supabase client (cùng cách cấu hình với app "Việc Của Tôi") ----------
// PHẢI đặt 2 biến môi trường sau trong .env (Vite) hoặc Environment Variables của Vercel:
//   VITE_SUPABASE_URL=https://xxxxx.supabase.co
//   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
// (Có thể dùng LẠI đúng project Supabase và đúng 2 biến môi trường bạn đã tạo cho app
// "Việc Của Tôi" — app này chỉ thêm 4 bảng mới, không đụng tới bảng tasks cũ.)
const SUPABASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  (typeof process !== "undefined" && process.env && process.env.REACT_APP_SUPABASE_URL) ||
  "";
const SUPABASE_ANON_KEY =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== "undefined" && process.env && process.env.REACT_APP_SUPABASE_ANON_KEY) ||
  "";
const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// Chỉ true khi đang chạy `npm run dev` (Vite dev server) / môi trường development — dùng để ẩn
// hẳn nút chuyển đổi xem thử "Web ⇄ App" khỏi bản THẬT đã build/deploy cho người dùng cuối,
// vì nút đó chỉ có ích lúc code/xem thử giao diện, không nên xuất hiện khi dùng thực tế.
const IS_DEV =
  (typeof import.meta !== "undefined" && import.meta.env && !!import.meta.env.DEV) ||
  (typeof process !== "undefined" && process.env && process.env.NODE_ENV === "development");

/* ---------- mapping: hàng dữ liệu Supabase (snake_case) <-> object dùng trong UI (camelCase) ---------- */
function mapCategoriesFromRows(catRows, subRows) {
  const subsByCategory = new Map();
  (subRows || []).forEach((s) => {
    if (!subsByCategory.has(s.category_id)) subsByCategory.set(s.category_id, []);
    subsByCategory.get(s.category_id).push({ id: s.id, name: s.name });
  });
  const build = (type) =>
    (catRows || [])
      .filter((c) => c.type === type)
      .sort((a, b) => a.position - b.position || a.id - b.id)
      .map((c) => ({ id: c.id, name: c.name, subs: (subsByCategory.get(c.id) || []).map((s) => s.name) }));
  return { income: build("income"), expense: build("expense") };
}
function mapTransactionRow(row) {
  return {
    id: row.id,
    type: row.type,
    date: row.date,
    category: row.category,
    subcategory: row.subcategory || "",
    amount: Number(row.amount),
    paymentMethod: row.payment_method === "cash" ? "cash" : row.payment_method === "credit" ? "credit" : "bank",
    // Chỉ có ý nghĩa khi paymentMethod==="credit". "creditPaidAmount" = SỐ TIỀN đã trả CHO RIÊNG
    // giao dịch quẹt thẻ này tính lũy kế qua mọi lần thanh toán (có thể trả LÀM NHIỀU LẦN, mỗi
    // lần một phần, xem planCreditPayment/payCreditTransactions) — row.credit_paid_amount có thể
    // undefined nếu DB chưa chạy migration thêm cột này, coi như 0.
    // "creditPaid" (đã trả ĐỦ) suy ra trực tiếp từ creditPaidAmount >= amount — KHÔNG còn là cờ
    // lưu riêng trong DB nữa (cột credit_paid cũ, nếu còn, không được đọc ở đây) — để tự động nhất
    // quán, tránh 2 nguồn có thể lệch nhau. true khi đã trả đủ: CHỈ đổi NHÃN hiển thị ở Nhật ký
    // giao dịch (xem PaymentMethodBadge + payCreditTransactions), không ảnh hưởng
    // paymentMethod/accounting của giao dịch gốc.
    creditPaidAmount: Number(row.credit_paid_amount || 0),
    creditPaid: Number(row.amount) > 0 && Number(row.credit_paid_amount || 0) >= Number(row.amount),
  };
}
function mapWalletTransferRow(row) {
  return { id: row.id, date: row.date, direction: row.direction, amount: Number(row.amount), note: row.note || "", createdAt: row.created_at };
}
// Sổ cái thẻ tín dụng (fin_credit_card_ledger) — xem khối comment "THẺ TÍN DỤNG" ở trên.
// type: "payment" (trả nợ, luôn dương) | "cashback" (hoàn tiền, luôn dương) |
// "adjustment" (điều chỉnh, có thể âm/dương). wallet chỉ có giá trị khi type === "payment".
function mapCreditLedgerRow(row) {
  return {
    id: row.id,
    type: row.type,
    date: row.date,
    amount: Number(row.amount),
    wallet: row.wallet || null,
    note: row.note || "",
    createdAt: row.created_at,
  };
}
// ---- Bản ghi THANH TOÁN thẻ theo từng giao dịch (hỗ trợ trả MỘT PHẦN mỗi giao dịch) ----
// Mỗi lần thanh toán ghi 1 bản ghi sổ cái type="payment" (wallet="bank") cho TỔNG số tiền các giao
// dịch được chọn, kèm danh sách "id:số_tiền_trả_ĐỢT_NÀY" ở CUỐI ghi chú dạng " ⟦id1:amt1,id2:amt2⟧"
// (không cần thêm cột/bảng mới cho bản ghi sổ cái). "amt" là phần tiền đợt thanh toán NÀY góp vào
// giao dịch đó — có thể nhỏ hơn tổng giá trị giao dịch nếu trả một phần (phần còn thiếu vẫn là nợ
// thẻ tín dụng, chờ thanh toán đợt sau). Khi XOÁ/SỬA bản ghi thì dùng đúng số tiền "amt" này để trừ
// lại khỏi "creditPaidAmount" của từng giao dịch (không phải trừ hết/reset về 0, vì giao dịch đó có
// thể còn được góp trả bởi các bản ghi KHÁC nữa). Bản ghi CŨ trước khi có cơ chế trả từng phần chỉ
// có id không có ":amt" (dạng "⟦id1,id2⟧") — vẫn đọc được, coi amt = toàn bộ amount của giao dịch
// đó tại thời điểm xử lý (vì thời đó chỉ có trả đủ 100%, không có trả một phần).
const CREDIT_PAY_IDS_RE = /\s*⟦([^⟧]*)⟧\s*$/;
function parseCreditPaymentNote(note) {
  const raw = note || "";
  const m = raw.match(CREDIT_PAY_IDS_RE);
  const text = raw.replace(CREDIT_PAY_IDS_RE, "");
  // Ghi chú riêng của người dùng nằm sau " — " (xem buildCreditPaymentNote) — dùng khi SỬA bản ghi.
  const i = text.indexOf(" — ");
  // entries: [{ id, amount }] — amount=null nghĩa là bản ghi CŨ (chưa có ":amt"), nơi gọi cần tự
  // suy ra số tiền thật từ transaction.amount (xem comment ở trên).
  const entries = m
    ? m[1]
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean)
        .map((pair) => {
          const [id, amt] = pair.split(":");
          return { id: id.trim(), amount: amt != null && amt !== "" ? Number(amt) : null };
        })
    : [];
  return {
    text,
    txIds: entries.map((e) => e.id),
    txAmounts: entries, // dùng khi cần biết chính xác số tiền đợt này đã góp vào từng giao dịch
    userNote: i >= 0 ? text.slice(i + 3) : "",
  };
}
// "items": mảng các "selected" trả về từ planCreditPayment — mỗi item là transaction gốc (đã spread)
// kèm thêm field "payAmount" (số tiền đợt thanh toán NÀY góp vào item.id, có thể < item.amount nếu
// trả một phần, hoặc < phần còn nợ nếu item đã được trả một phần từ trước).
function buildCreditPaymentNote(items, extraNote, refundUsed) {
  // "isPartial": sau đợt trả này, giao dịch vẫn còn nợ lại (baselinePaid + payAmount < amount) —
  // baselinePaid là phần ĐÃ trả từ các đợt TRƯỚC (item.creditPaidAmount vốn đã loại trừ sẵn đợt
  // đang sửa — xem planCreditPayment), nên so sánh thẳng (item.creditPaidAmount||0) + payAmount với
  // item.amount là đúng.
  const names = items.slice(0, 3).map((item) => {
    const base = item.subcategory ? `${item.category} · ${item.subcategory}` : item.category;
    const isPartial = (item.creditPaidAmount || 0) + item.payAmount < item.amount;
    return isPartial ? `${base} (một phần ${fmt(item.payAmount)})` : base;
  });
  const more = items.length > 3 ? `, +${items.length - 3} giao dịch khác` : "";
  const head = items.length === 1 ? "Thanh toán" : `Thanh toán ${items.length} giao dịch`;
  const refund = refundUsed > 0 ? ` (trừ hoàn tiền ${fmt(refundUsed)})` : "";
  const extra = extraNote ? ` — ${extraNote}` : "";
  const idsPart = items.map((item) => `${item.id}:${item.payAmount}`).join(",");
  return `${head}: ${names.join(", ")}${more}${refund}${extra} ⟦${idsPart}⟧`;
}
// KẾ HOẠCH thanh toán thẻ cho tập giao dịch đã chọn — dùng chung cho màn hình (hiển thị) và các hàm
// lưu (payCreditTransactions / updateCreditPayment) để hai bên luôn cho CÙNG một kết quả. Hỗ trợ
// TRẢ MỘT PHẦN: mỗi giao dịch có thể được trả thành nhiều đợt, mỗi đợt một số tiền tùy ý (không bắt
// buộc trả đủ 100% giao dịch trong 1 lần) — phần chưa trả hết vẫn là nợ thẻ, chờ đợt sau.
//  - payable: các quẹt thẻ của kỳ đã chốt CÒN NỢ (remaining > 0), mỗi item có thêm "remaining" =
//    amount − creditPaidAmount (phần CÒN PHẢI TRẢ của riêng giao dịch đó, sau các đợt trả trước);
//  - txAmounts: { [txId]: số tiền muốn trả đợt NÀY cho giao dịch đó } — có thể < remaining (trả một
//    phần) hoặc = remaining (trả hết phần còn lại); tự động CLAMP về [0, remaining], giá trị 0 coi
//    như bỏ chọn;
//  - selected: các payable đã chọn, mỗi item có thêm "payAmount" (số tiền ĐÃ CLAMP của đợt này);
//  - gross: tổng payAmount; refundUsed: tiền hoàn khả dụng được TỰ ĐỘNG trừ vào;
//  - transfer: số tiền thật phải chuyển khoản = gross − refundUsed;
//  - bankAvailable: tiền trong tài khoản dùng được (khi SỬA 1 bản ghi thì cộng lại phần bản ghi đó
//    đã trừ) — excludeEntryId = tính "như thể bản ghi đang sửa chưa từng tồn tại", bằng cách TRỪ
//    LẠI đúng số tiền bản ghi đó đã góp vào từng giao dịch (không phải reset về "chưa trả" hoàn
//    toàn — giao dịch đó có thể còn được góp trả bởi các bản ghi KHÁC ngoài bản ghi đang sửa).
function planCreditPayment({ transactions, ledger, settings, today, txAmounts, excludeEntryId, bankBalance }) {
  let txs = transactions;
  let led = ledger || [];
  let freedBank = 0;
  let oldAmounts = []; // [{ id, amount }] — amount=null nghĩa là bản ghi CŨ kiểu "cả giao dịch" (xem parseCreditPaymentNote)
  if (excludeEntryId != null) {
    const entry = led.find((e) => e.id === excludeEntryId);
    if (entry) {
      oldAmounts = parseCreditPaymentNote(entry.note).txAmounts;
      led = led.filter((e) => e.id !== excludeEntryId);
      const oldById = new Map(oldAmounts.map((e) => [String(e.id), e.amount]));
      txs = transactions.map((t) => {
        if (!oldById.has(String(t.id))) return t;
        const raw = oldById.get(String(t.id));
        const contributed = raw == null ? t.amount : raw; // null = bản ghi cũ, coi như đã góp trọn giao dịch
        const baseline = Math.max(0, (t.creditPaidAmount || 0) - contributed);
        return { ...t, creditPaidAmount: baseline, creditPaid: t.amount > 0 && baseline >= t.amount };
      });
      if (entry.wallet === "bank") freedBank = entry.amount;
    }
  }
  const status = getCreditCardStatus(txs, settings, today, led);
  if (!status) return { status: null, payable: [], selected: [], gross: 0, refundAvailable: 0, refundUsed: 0, transfer: 0, oldAmounts, bankAvailable: bankBalance + freedBank };
  const amtMap = new Map(Object.entries(txAmounts || {}));
  const payable = txs
    .filter((t) => t.paymentMethod === "credit" && t.type === "expense" && !t.creditPaid && t.date < status.current.start)
    .map((t) => ({ ...t, remaining: Math.max(0, t.amount - (t.creditPaidAmount || 0)) }))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const selected = payable
    .map((t) => ({ ...t, payAmount: Math.max(0, Math.min(Number(amtMap.get(String(t.id))) || 0, t.remaining)) }))
    .filter((t) => t.payAmount > 0);
  const gross = selected.reduce((s, t) => s + t.payAmount, 0);
  const refundUsed = Math.min(status.refundAvailable, gross);
  return { status, payable, selected, gross, refundAvailable: status.refundAvailable, refundUsed, transfer: gross - refundUsed, oldAmounts, bankAvailable: bankBalance + freedBank };
}
// Chuẩn hoá chuỗi để tìm kiếm không phân biệt hoa/thường và dấu tiếng Việt.
function normalizeSearchVN(s) {
  return (s || "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}
function mapBudgetTransferRow(row) {
  return {
    id: row.id,
    month: row.month,
    date: row.date,
    from: row.from_category,
    to: row.to_category,
    amount: Number(row.amount),
    createdAt: row.created_at,
  };
}
function mapBudgetsFromRows(rows) {
  const budgets = {};
  (rows || []).forEach((r) => {
    if (!budgets[r.month]) budgets[r.month] = { total: null, categories: {} };
    budgets[r.month].categories[r.category] = Number(r.amount);
  });
  return budgets;
}

// ---------- Small UI atoms ----------
// "breakdown" (tuỳ chọn): danh sách các dòng nhỏ giải thích các thành phần cộng lại thành
// "value" ở trên — dùng cho trường hợp "Tổng thu nhập tháng" giờ gồm cả số dư mang sang từ
// tháng trước cộng với thu nhập thật của tháng này, để người dùng nhìn ra ngay 2 phần đó.
// Thẻ luôn cao bằng NHAU trong cùng 1 hàng (nhờ "h-full" + grid cha có "items-stretch"), và nội
// dung được CĂN GIỮA theo chiều dọc ("justify-center") — nhờ vậy các thẻ không có "breakdown"
// (ngắn hơn) vẫn nhìn cân đối, không bị dồn hết lên trên rồi để trống mảng lớn phía dưới.
function KpiCard({ icon: Icon, label, value, accent, breakdown, valueClass = "text-2xl" }) {
  return (
    <div
      className="rounded-2xl bg-white p-4 h-full flex flex-col justify-center"
      style={{ borderLeft: `3px solid ${accent}` }}
    >
      <div className="flex items-center gap-2 mb-2">
        <Icon size={15} style={{ color: accent }} />
      </div>
      <p className={`${valueClass} font-medium ff-mono`} style={{ color: T.ink }}>{value}</p>
      <p className="text-xs mt-0.5" style={{ color: T.muted }}>{label}</p>
      {breakdown && breakdown.length > 0 && (
        <div className="mt-2 pt-2 space-y-0.5" style={{ borderTop: `1px dashed ${T.border}` }}>
          {breakdown.map((b, i) =>
            b.stacked ? (
              // Dòng "xếp dọc": nhãn ở trên, giá trị ở dưới — dùng khi giá trị dài, tránh bị xuống dòng lộn xộn.
              <div key={i} className="text-[11px]">
                <p style={{ color: T.muted }}>{b.label}</p>
                <p className="ff-mono" style={{ color: T.ink }}>{b.value}</p>
              </div>
            ) : (
              // "b.color": màu CHỮ của GIÁ TRỊ (không đổi màu nhãn) — dùng khi 1 dòng breakdown cần
              // nhấn mạnh rõ hơn ink mặc định, VD dư nợ thẻ tín dụng đã quá hạn hiển thị màu rust,
              // khớp với màu accent của chính thẻ KPI "Dư nợ cuối kỳ" ở tab Thẻ tín dụng.
              <div key={i} className="flex items-center justify-between text-[11px]">
                <span style={{ color: T.muted }}>{b.label}</span>
                <span className="ff-mono" style={{ color: b.color || T.ink }}>{b.value}</span>
              </div>
            )
          )}
        </div>
      )}
    </div>
  );
}

// Số ngày (có dấu, âm = đã qua) từ HÔM NAY tới một ngày ISO cho trước. Tính bằng cách dựng lại
// 2 mốc Date ở local time rồi lấy hiệu số mili-giây / 86400000 — không dùng "today" string so
// sánh trực tiếp vì cần ra SỐ NGÀY cụ thể để hiển thị đếm ngược, không chỉ biết trước/sau.
function daysFromToday(dateISO) {
  const today = todayISO();
  const [y1, m1, d1] = today.split("-").map(Number);
  const [y2, m2, d2] = dateISO.split("-").map(Number);
  return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / 86400000);
}

function MonthPicker({ value, onChange, className = "" }) {
  return (
    <input
      type="month"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`rounded-lg border px-3 py-1.5 text-sm focus:outline-none ${className}`}
      style={{ borderColor: T.border, color: T.ink, background: T.card }}
    />
  );
}

function ViewToggle({ value, onChange, full = false }) {
  const opts = [
    { id: "web", label: "Web", icon: Monitor },
    { id: "app", label: "App", icon: Smartphone },
  ];
  return (
    <div className={`flex rounded-lg p-0.5 ${full ? "w-full" : ""}`} style={{ background: T.page, border: `1px solid ${T.border}` }}>
      {opts.map((o) => {
        const Icon = o.icon;
        const active = value === o.id;
        return (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${full ? "flex-1" : ""}`}
            style={active ? { background: T.inkSolid, color: "#fff" } : { color: T.muted }}
          >
            <Icon size={13} /> {o.label}
          </button>
        );
      })}
    </div>
  );
}

function IconViewToggle({ value, onChange }) {
  const opts = [
    { id: "web", icon: Monitor },
    { id: "app", icon: Smartphone },
  ];
  return (
    <div className="flex gap-1.5">
      {opts.map((o) => {
        const Icon = o.icon;
        const active = value === o.id;
        return (
          <button
            key={o.id}
            onClick={() => onChange(o.id)}
            aria-label={o.id}
            className="w-8 h-8 rounded-lg flex items-center justify-center transition-colors"
            style={active ? { background: T.inkSolid, color: "#fff" } : { background: T.card, border: `1px solid ${T.border}`, color: T.muted }}
          >
            <Icon size={15} />
          </button>
        );
      })}
    </div>
  );
}

function AmountVisibilityToggle({ hidden, onChange, full = false }) {
  return (
    <button
      onClick={() => onChange(!hidden)}
      aria-label={hidden ? "Hiện số tiền" : "Ẩn số tiền"}
      className={`flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors ${full ? "w-full py-1.5" : "w-8 h-8"}`}
      style={hidden ? { background: T.inkSolid, color: "#fff" } : { background: T.card, border: `1px solid ${T.border}`, color: T.muted }}
    >
      {hidden ? <EyeOff size={full ? 13 : 15} /> : <Eye size={full ? 13 : 15} />}
      {full && <span>{hidden ? "Đã ẩn số tiền" : "Ẩn số tiền"}</span>}
    </button>
  );
}

// Ô chọn ngày dùng CHUNG cho cả app — vẫn dùng input[type=date] GỐC của trình duyệt bên dưới
// (giữ nguyên lịch bật lên khi bấm, giới hạn min/max, không cho chọn ngày tương lai...), nhưng
// phần CHỮ ngày/tháng/năm do trình duyệt tự in ra (mỗi máy một kiểu: có máy mm/dd/yyyy, có máy
// yyyy-mm-dd...) được ẩn đi (color: "transparent", chỉ ẩn MÀU CHỮ, không đụng tới viền/nền nên ô
// vẫn có viền + bo góc + nền như input thường) và đè lên bằng một dòng chữ TỰ VIẾT luôn theo
// đúng "dd/mm/yyyy" (formatDateVN) — nhờ vậy hiển thị thống nhất một kiểu, không phụ thuộc định
// dạng mặc định của từng trình duyệt/hệ điều hành, mà chức năng chọn ngày vẫn y hệt input ngày
// bình thường (bấm vào đâu trong ô cũng mở được lịch, vì input gốc phủ kín toàn ô).
// Kỹ thuật: dùng CSS grid, đặt cả input thật VÀ dòng chữ đè lên CÙNG MỘT Ô LƯỚI (gridArea 1/1)
// để chúng chồng khít lên nhau — tách riêng "wrapperClassName" (các class quyết định KÍCH
// THƯỚC/chiếm chỗ trong layout cha, VD "flex-1 min-w-0" hoặc "w-full") khỏi "fieldClassName"
// (các class thị giác: viền, bo góc, padding, cỡ chữ — áp y hệt cho cả input lẫn dòng chữ đè để
// 2 lớp luôn khớp kích thước, không lệch pixel).
function DateInputVN({ value, onChange, min, max, wrapperClassName = "", fieldClassName, style, placeholder = "dd/mm/yyyy", inputRef }) {
  const display = formatDateVN(value);
  return (
    <div className={`grid ${wrapperClassName}`}>
      <input
        ref={inputRef}
        type="date"
        value={value}
        min={min}
        max={max}
        onChange={onChange}
        className={fieldClassName}
        style={{ ...style, gridArea: "1 / 1", color: "transparent" }}
      />
      <span
        className={fieldClassName}
        style={{
          gridArea: "1 / 1",
          pointerEvents: "none",
          border: "1px solid transparent",
          background: "transparent",
          display: "flex",
          alignItems: "center",
          color: display ? (style?.color || T.ink) : T.muted,
        }}
      >
        {display || placeholder}
      </span>
    </div>
  );
}

// Panel xác nhận THANH TOÁN THẺ TÍN DỤNG — thay vì nhồi tất cả thông tin vào 1 đoạn văn cảnh báo
// (khó đọc khi có nhiều giao dịch), hiển thị như một bảng thông tin: liệt kê từng giao dịch được
// chọn (số tiền trả đợt này, "Trả hết"/"Một phần" + số còn lại), rồi tới phần tổng kết số tiền.
function PayConfirmModal({ open, title, items, payDate, payTotal, refundUsed, payTransfer, confirmLabel, paying, insufficientMsg, onConfirm, onCancel, hideAmounts }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(32,38,31,0.45)" }}
      onClick={onCancel}
    >
      <div
        className="rounded-2xl bg-white p-5 w-full max-w-md"
        style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.25)", maxHeight: "85vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold mb-1 ff-serif" style={{ color: T.ink, fontSize: 16 }}>{title}</h3>
        <p className="text-xs mb-3" style={{ color: T.muted }}>Chuyển khoản vào ngày {formatDateVN(payDate)}</p>

        <div className="rounded-xl overflow-y-auto mb-3" style={{ border: `1px solid ${T.border}`, maxHeight: 220 }}>
          {items.map((t, idx) => {
            const full = t.payAmount >= t.remaining;
            return (
              <div
                key={t.id}
                className="flex items-center justify-between gap-2 px-3 py-2"
                style={idx !== items.length - 1 ? { borderBottom: `1px solid ${T.border}` } : {}}
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate" style={{ color: T.ink }}>
                    {t.category}{t.subcategory ? ` · ${t.subcategory}` : ""}
                  </p>
                  <p className="text-[11px]" style={{ color: full ? T.green : T.sage }}>
                    {full ? "Trả hết" : `Một phần — còn lại ${mfmt(t.remaining - t.payAmount, hideAmounts)}`}
                  </p>
                </div>
                <p className="text-sm font-semibold ff-mono shrink-0" style={{ color: T.ink }}>
                  {mfmt(t.payAmount, hideAmounts)}
                </p>
              </div>
            );
          })}
        </div>

        <div className="rounded-xl p-3 mb-4 space-y-1.5" style={{ background: T.page }}>
          <div className="flex items-center justify-between text-sm">
            <span style={{ color: T.muted }}>Tổng {items.length} giao dịch</span>
            <span className="font-medium ff-mono" style={{ color: T.ink }}>{mfmt(payTotal, hideAmounts)}</span>
          </div>
          {refundUsed > 0 && (
            <div className="flex items-center justify-between text-sm">
              <span style={{ color: T.muted }}>Trừ hoàn tiền</span>
              <span className="font-medium ff-mono" style={{ color: T.sage }}>−{mfmt(refundUsed, hideAmounts)}</span>
            </div>
          )}
          <div className="flex items-center justify-between text-sm pt-1" style={{ borderTop: `1px solid ${T.border}` }}>
            <span className="font-semibold" style={{ color: T.ink }}>Chuyển khoản từ ngân hàng</span>
            <span className="font-semibold ff-mono" style={{ color: T.ink }}>{mfmt(payTransfer, hideAmounts)}</span>
          </div>
        </div>

        {insufficientMsg && (
          <p className="text-xs mb-3 rounded-lg px-3 py-2" style={{ background: T.rustSoft, color: T.rust }}>{insufficientMsg}</p>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border px-3.5 py-2 text-sm font-medium"
            style={{ borderColor: T.border, color: T.muted, background: T.card }}
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={paying}
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-white disabled:opacity-60"
            style={{ background: T.inkSolid }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// Panel xác nhận xoá dùng chung cho cả app — thay cho window.confirm() mặc định của trình
// duyệt (kiểu hộp thoại "localhost:xxxx says...") bằng một modal đồng bộ giao diện với app.
function ConfirmModal({ open, title = "Xác nhận xoá", message, confirmLabel = "Xoá", cancelLabel = "Hủy", confirmColor = T.rustSolid, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(32,38,31,0.45)" }}
      onClick={onCancel}
    >
      <div
        className="rounded-2xl bg-white p-5 w-full max-w-sm"
        style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.25)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold mb-2 ff-serif" style={{ color: T.ink, fontSize: 16 }}>{title}</h3>
        <p className="text-sm mb-5 leading-relaxed" style={{ color: T.muted }}>{message}</p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border px-3.5 py-2 text-sm font-medium"
            style={{ borderColor: T.border, color: T.muted, background: T.card }}
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg px-3.5 py-2 text-sm font-medium text-white"
            style={{ background: confirmColor }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- Ô chọn dùng cho bộ lọc của biểu đồ "Chi tiêu theo thứ trong tuần" ----------
function FilterSelect({ label, value, onChange, options, placeholder, disabled, allowEmpty = true }) {
  return (
    <div>
      <label className="text-[11px] font-semibold block mb-1" style={{ color: T.muted, letterSpacing: 0.3 }}>{label}</label>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none disabled:opacity-50"
        style={{ borderColor: T.border, color: T.ink, background: T.card }}
      >
        {allowEmpty && <option value="">{placeholder}</option>}
        {options.map((o) => (<option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
    </div>
  );
}

// ---------- "Chi tiêu theo thứ trong tuần" — biểu đồ có thể "khoan sâu" (drill-down) ----------
// Bấm vào 1 cột "thứ" -> đổi trục X sang xem theo DANH MỤC của đúng thứ đó.
// Bấm tiếp vào 1 cột danh mục -> đổi trục X sang xem theo CHI TIẾT của đúng danh mục đó.
// 3 bộ lọc (Tháng / Danh mục / Chi tiết) ở trên LUÔN hiển thị dù đang ở mức xem nào — đổi bất
// kỳ bộ lọc nào cũng sẽ tự quay về mức xem "theo thứ" ban đầu (reset phần đã khoan sâu).
// Biểu đồ này CỐ Ý dùng bảng màu TRUNG TÍNH riêng (không dùng xanh lá "thu nhập" hay đỏ "chi
// vượt"/cảnh báo của app) — tránh gây hiểu lầm rằng các cột ở đây mang ý nghĩa tốt/xấu.
const NEUTRAL_BAR_COLORS_BY_THEME = {
  light: ["#2B2F27", "#454B3E", "#5F6656", "#7A8168", "#959B81", "#B1B6A0", "#CBCDBB"],
  dark: ["#D8D5C9", "#BFBBA9", "#A6A08C", "#8D8870", "#746F57", "#5B5740", "#423F2C"],
};
const NEUTRAL_BAR_COLORS = NEUTRAL_BAR_COLORS_BY_THEME.light;
function neutralColorFor(name, index, palette = NEUTRAL_BAR_COLORS) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return palette[Math.abs(h + (index || 0)) % palette.length];
}
function WeekdaySpendingCard({ transactions, categories, month, hideAmounts, viewMode = "web", theme = "light" }) {
  const mobile = viewMode === "app";
  // Màu thật (không phải var()) cho các thuộc tính SVG của recharts — xem comment ở CHART_HEX.
  const CT = CHART_HEX[theme] || CHART_HEX.light;
  const NEUTRAL_CP = NEUTRAL_BAR_COLORS_BY_THEME[theme] || NEUTRAL_BAR_COLORS_BY_THEME.light;
  const chartUI = {
    axisFont: mobile ? 9 : 11,
    labelFont: mobile ? 9 : 11,
    chartHeight: mobile ? 230 : 260,
  };

  // Danh sách các tháng có phát sinh chi tiêu, để đổ vào bộ lọc "THÁNG" (luôn có tháng hiện tại).
  // Chỉ tính tháng có PHẦN ĐÃ TÍNH LÀ CHI THẬT (budgetAmountOf > 0) — thẻ tín dụng chưa trả đồng
  // nào thì chưa tính; trả một phần thì đã tính phần đó (xem comment ở computeCumulativeUnallocated).
  const availableMonths = useMemo(() => {
    const set = new Set(
      transactions.filter((t) => t.type === "expense" && budgetAmountOf(t) > 0).map((t) => t.date.slice(0, 7))
    );
    set.add(month);
    return Array.from(set).sort().reverse();
  }, [transactions, month]);

  const [filterMonth, setFilterMonth] = useState(month);
  const [filterCategory, setFilterCategory] = useState("");
  const [filterSubcategory, setFilterSubcategory] = useState("");
  // Mức đang "khoan sâu" tới: drillDay = thứ đang chọn (0-6), drillCategory = danh mục đang chọn.
  const [drillDay, setDrillDay] = useState(null);
  const [drillCategory, setDrillCategory] = useState(null);

  // "Chi tiết" chỉ có lựa chọn khi đã chọn 1 "Danh mục" cụ thể.
  const subOptionsForFilter = useMemo(() => {
    if (!filterCategory) return [];
    const cat = categories.expense.find((c) => c.name === filterCategory);
    return cat ? cat.subs : [];
  }, [categories, filterCategory]);

  const resetDrill = () => { setDrillDay(null); setDrillCategory(null); };
  const handleMonthChange = (v) => { setFilterMonth(v); resetDrill(); };
  const handleCategoryChange = (v) => { setFilterCategory(v); setFilterSubcategory(""); resetDrill(); };
  const handleSubcategoryChange = (v) => { setFilterSubcategory(v); resetDrill(); };

  // Tập giao dịch CHI TIÊU khớp với 3 bộ lọc phía trên (chưa tính phần khoan sâu theo thứ).
  // Loại trừ thẻ tín dụng CHƯA trả đồng nào (xem comment ở availableMonths bên trên).
  const baseFiltered = useMemo(() => transactions.filter((t) =>
    t.type === "expense" &&
    budgetAmountOf(t) > 0 &&
    t.date.startsWith(filterMonth) &&
    (!filterCategory || t.category === filterCategory) &&
    (!filterSubcategory || t.subcategory === filterSubcategory)
  ), [transactions, filterMonth, filterCategory, filterSubcategory]);

  // Số cấp còn có thể khoan sâu thêm, tuỳ theo bộ lọc Danh mục/Chi tiết đang chọn:
  //  - Chưa chọn gì            -> khoan được 2 cấp (thứ -> danh mục -> chi tiết)
  //  - Đã chọn Danh mục        -> khoan được 1 cấp (thứ -> chi tiết, vì danh mục đã cố định)
  //  - Đã chọn cả 2            -> không khoan thêm được nữa (đã ở mức chi tiết nhất)
  const maxDepth = filterSubcategory ? 0 : filterCategory ? 1 : 2;

  const dayFiltered = useMemo(() => {
    if (drillDay === null) return null;
    return baseFiltered.filter((t) => weekdayOf(t.date) === drillDay);
  }, [baseFiltered, drillDay]);

  let level = 0;
  if (drillDay !== null) level = 1;
  if (drillDay !== null && drillCategory !== null) level = 2;

  const chartData = useMemo(() => {
    if (level === 0) {
      const totals = {};
      VN_WEEKDAY_ORDER.forEach((wd) => (totals[wd] = 0));
      baseFiltered.forEach((t) => { totals[weekdayOf(t.date)] += budgetAmountOf(t); });
      return VN_WEEKDAY_ORDER.map((wd) => ({ key: wd, name: VN_WEEKDAY_LABELS[wd], value: totals[wd], color: CT.ink }));
    }
    if (level === 1) {
      // Nếu chưa chọn Danh mục ở bộ lọc trên -> khoan theo danh mục; nếu đã chọn rồi (cố định
      // 1 danh mục) thì khoan thẳng theo chi tiết luôn (không cần thêm 1 cú bấm nữa).
      const groupByCategory = !filterCategory;
      const totals = {};
      (dayFiltered || []).forEach((t) => {
        const key = groupByCategory ? t.category : (t.subcategory || "Khác");
        totals[key] = (totals[key] || 0) + budgetAmountOf(t);
      });
      return Object.entries(totals).map(([name, value], i) => ({ name, value, color: neutralColorFor(name, i, NEUTRAL_CP) })).sort((a, b) => b.value - a.value);
    }
    const totals = {};
    (dayFiltered || []).filter((t) => t.category === drillCategory).forEach((t) => {
      const key = t.subcategory || "Khác";
      totals[key] = (totals[key] || 0) + budgetAmountOf(t);
    });
    return Object.entries(totals).map(([name, value], i) => ({ name, value, color: neutralColorFor(name, i, NEUTRAL_CP) })).sort((a, b) => b.value - a.value);
  }, [level, baseFiltered, dayFiltered, filterCategory, drillCategory, theme]);

  const total = useMemo(() => chartData.reduce((s, d) => s + d.value, 0), [chartData]);

  const canDrillFurther = level < maxDepth;

  const handleBarClick = (data) => {
    if (!canDrillFurther || !data) return;
    const entry = data.payload || data;
    if (level === 0) setDrillDay(entry.key);
    else if (level === 1 && !filterCategory) setDrillCategory(entry.name);
  };

  const title = level === 0
    ? "Chi tiêu theo thứ trong tuần"
    : level === 1
      ? `Chi tiêu theo ${filterCategory ? "chi tiết" : "danh mục"} — ${VN_WEEKDAY_LABELS[drillDay]}`
      : `Chi tiêu theo chi tiết — ${drillCategory}`;

  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <h3 className="text-sm font-medium" style={{ color: T.ink }}>{title}</h3>
        <p className="text-2xl font-medium ff-mono shrink-0" style={{ color: T.ink }}>{mfmt(total, hideAmounts)}</p>
      </div>

      <div className={`grid gap-3 mb-3 ${mobile ? "grid-cols-1" : "grid-cols-3"}`}>
        <FilterSelect
          label="THÁNG"
          value={filterMonth}
          onChange={handleMonthChange}
          options={availableMonths.map((ym) => ({ value: ym, label: monthLabel(ym) }))}
          allowEmpty={false}
        />
        <FilterSelect
          label="DANH MỤC"
          value={filterCategory}
          onChange={handleCategoryChange}
          options={categories.expense.map((c) => ({ value: c.name, label: c.name }))}
          placeholder="Tất cả danh mục"
        />
        <FilterSelect
          label="CHI TIẾT"
          value={filterSubcategory}
          onChange={handleSubcategoryChange}
          options={subOptionsForFilter.map((s) => ({ value: s, label: s }))}
          placeholder={filterCategory ? "Tất cả chi tiết" : "— Chọn danh mục trước —"}
          disabled={!filterCategory}
        />
      </div>

      {level > 0 && (
        <div className="flex items-center gap-1.5 text-xs mb-3 flex-wrap">
          <button type="button" onClick={resetDrill} className="font-medium" style={{ color: T.sage }}>Tất cả</button>
          <ChevronRight size={12} style={{ color: T.muted }} />
          <button
            type="button"
            onClick={() => setDrillCategory(null)}
            className="font-medium"
            style={{ color: level === 1 ? T.ink : T.sage }}
          >
            {VN_WEEKDAY_LABELS[drillDay]}
          </button>
          {level === 2 && (
            <>
              <ChevronRight size={12} style={{ color: T.muted }} />
              <span className="font-medium" style={{ color: T.ink }}>{drillCategory}</span>
            </>
          )}
        </div>
      )}

      {chartData.length === 0 || total === 0 ? (
        <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu phù hợp với bộ lọc hiện tại.</p>
      ) : (
        <div style={{ width: "100%", height: chartUI.chartHeight }} className="mt-2">
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: chartUI.axisFont, fill: CT.muted }}
                interval={0}
                angle={mobile ? -30 : 0}
                textAnchor={mobile ? "end" : "middle"}
                height={mobile ? 50 : 30}
              />
              <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
              <Tooltip cursor={{ fill: CT.border, opacity: 0.45 }} formatter={(v) => [mfmt(v, hideAmounts), "Số tiền"]} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
              <Bar
                dataKey="value"
                radius={[4, 4, 0, 0]}
                onClick={handleBarClick}
                cursor={canDrillFurther ? "pointer" : "default"}
              >
                <LabelList dataKey="value" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted }} />
                {chartData.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ---------- Tab 1: Overview ----------
function OverviewTab({ transactions, month, budgets, categories, hideAmounts, viewMode = "web", walletBalances, isActive = true, cumulativeUnallocated, carryOverBalance = 0, theme = "light", creditCardSettings, creditLedger }) {
  const mobile = viewMode === "app";
  // Màu thật (không phải var()) cho các thuộc tính SVG của recharts — xem comment ở CHART_HEX.
  const CT = CHART_HEX[theme] || CHART_HEX.light;
  const CP = CHART_COLORS_BY_THEME[theme] || CHART_COLORS_BY_THEME.light;
  // Kích thước chữ / góc nghiêng trục biểu đồ co giãn theo giao diện đang xem: ở "app"
  // (màn hình hẹp) chữ cần nhỏ hơn và nhãn trục X cần nghiêng nhiều hơn để không bị chật/đè chữ.
  const chartUI = {
    axisFont: mobile ? 9 : 11,
    // Nhãn tên danh mục ở trục X của biểu đồ "Ngân sách so với thực chi" — nhỏ hơn axisFont
    // thường một chút, vì tên danh mục (VD: "Cho ba má, bà ngoại, bé Ngọc") khá dài, dễ bị chật.
    categoryAxisFont: mobile ? 8 : 9.5,
    legendFont: mobile ? 10 : 12,
    labelFont: mobile ? 9 : 11,
    pctFont: mobile ? 10 : 12,
    xAngle: mobile ? -40 : -15,
    xHeight: mobile ? 68 : 50,
    chartHeight: mobile ? 240 : 280,
    pieHeight: mobile ? 200 : 220,
    // độ rộng 1 cột-ngày khi xem trên "app": đủ để 7 ngày gần nhất vừa khít vùng nhìn thấy
    dayColWidth: 46,
  };
  // txMonth KHÔNG loại giao dịch thẻ tín dụng nữa — mọi nơi đọc số tiền "đã chi thực tế" của từng
  // giao dịch dùng budgetAmountOf(t) thay vì t.amount thẳng: với giao dịch quẹt thẻ, hàm đó trả về
  // ĐÚNG phần đã trả (creditPaidAmount), nên trả một phần (VD 500k/1.5tr) đã tính NGAY 500k đó là
  // chi thật, phần còn lại (1tr) vẫn là nợ thẻ, chưa tính (xem comment ở computeCumulativeUnallocated).
  const txMonth = useMemo(
    () => transactions.filter((t) => t.date.startsWith(month)),
    [transactions, month]
  );
  const totalIncome = txMonth.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = txMonth.filter((t) => t.type === "expense").reduce((s, t) => s + budgetAmountOf(t), 0);
  // "Tổng thu nhập tháng" hiển thị ở KPI đầu trang = thu nhập THẬT của tháng này CỘNG THÊM số
  // dư còn lại từ cuối tháng trước ("carry-over") — số dư này KHÔNG phải một giao dịch thật,
  // chỉ là con số suy ra để biết tổng "nguồn tiền" đang có sẵn tính đến thời điểm hiện tại.
  const totalIncomeWithCarryOver = totalIncome + carryOverBalance;
  // KPI "Số dư" hiển thị ở đầu trang: số dư LŨY KẾ (tiền mặt + tài khoản CỘNG DỒN mọi giao dịch
  // từ trước tới nay) tính đến CUỐI tháng đang lọc — khớp đúng ý nghĩa với 2 ô "Tiền mặt hiện
  // có" / "Tiền trong tài khoản" bên dưới (vốn cũng là số lũy kế, không reset theo tháng).
  // Nhờ vậy khi xem một tháng chưa có giao dịch nào (VD tháng tới), KPI này vẫn hiện đúng số
  // tiền thực tế đang có trong ví — thay vì hiện 0đ gây hiểu lầm là "hết tiền".
  // Dùng chung computeCumulativeBalanceUpTo (đã loại trừ thẻ tín dụng) — xem comment ở hàm đó.
  const cumulativeBalance = useMemo(
    () => computeCumulativeBalanceUpTo(transactions, monthEnd(month)),
    [transactions, month]
  );

  // ---- Gộp THẺ TÍN DỤNG CHƯA THANH TOÁN vào 2 KPI "Tổng chi tiêu" và "Số dư tháng này" (phần
  // ĐÃ thanh toán đã nằm sẵn trong txMonth/totalExpense ở trên rồi — xem comment txMonth phía
  // trên — nên ở đây CHỈ cộng thêm phần CHƯA trả, tránh đếm trùng) ----
  // 1) Tổng chi tiêu = chi tiền mặt/chuyển khoản (đã gồm cả thẻ ĐÃ trả) + các khoản QUẸT THẺ
  //    CHƯA trả trong CÙNG THÁNG LỊCH (tính theo ngày quẹt). KHÔNG dùng "Phát sinh kỳ này"
  //    (spendThisCycle): con số đó tính theo kỳ sao kê, luôn lấy mốc "hôm nay" và reset về 0 sau
  //    ngày chốt — dùng nó sẽ làm KPI tụt xuống đúng ngày chốt dù khoản nợ vẫn còn đó.
  const creditExpenseMonth = useMemo(
    () => transactions
      .filter((t) => t.date.startsWith(month) && t.paymentMethod === "credit" && t.type === "expense" && !t.creditPaid)
      .reduce((s, t) => s + (t.amount - (t.creditPaidAmount || 0)), 0),
    [transactions, month]
  );
  const totalExpenseAll = totalExpense + creditExpenseMonth;
  // 2) Số dư tháng này = tiền thật đang có (tiền mặt + tài khoản) TRỪ TỔNG DƯ NỢ THẺ, cả 2 vế đều
  //    tính lũy kế đến hết tháng đang xem. Dùng tổng dư nợ (computeCreditDebt — gồm cả phần đã
  //    chốt chưa trả) chứ không dùng riêng phần "phát sinh kỳ này", nên qua ngày chốt sao kê số
  //    này KHÔNG đổi; khi trả thẻ từ tài khoản thì tiền thật và dư nợ cùng giảm nên cũng KHÔNG đổi.
  //    "Tiền thật" ở đây đã trừ các khoản TRẢ NỢ thẻ trong sổ cái (computeCumulativeBalanceUpTo
  //    chỉ tính từ giao dịch nên không trừ khoản này) — khớp với "Tiền mặt hiện có" + "Tiền trong
  //    tài khoản" ở tháng hiện tại.
  const balanceCutoff = monthEnd(month);
  const creditPaymentsToDate = useMemo(
    () => (creditLedger || [])
      .filter((e) => e.type === "payment" && e.date <= balanceCutoff)
      .reduce((s, e) => s + e.amount, 0),
    [creditLedger, balanceCutoff]
  );
  // Tách dư nợ tính tới cuối tháng đang xem (balanceCutoff) thành 2 phần KHÔNG GỘP LẪN VÀO NHAU:
  //  - closedDebtAtCutoff = "Dư nợ đã chốt (cần trả)": phần thuộc kỳ sao kê ĐÃ CHỐT trước đó, đã
  //    có hạn thanh toán cụ thể — y hệt "Dư nợ cuối kỳ" ở tab Thẻ tín dụng (lastClosed.amount).
  //  - openDebtAtCutoff = "Phát sinh chưa chốt": phần quẹt thẻ thuộc kỳ ĐANG MỞ tại thời điểm
  //    balanceCutoff, chưa có hạn trả — y hệt "Phát sinh kỳ này (chưa chốt)" ở card bên dưới.
  //  Gọi lại ĐÚNG getCreditCardStatus (dùng chung với tab Thẻ tín dụng) nhưng lấy mốc balanceCutoff
  //  thay vì "hôm nay", để khớp đúng tháng đang xem thay vì luôn lấy kỳ hiện tại.
  //  totalDebt = closedDebtAtCutoff + openDebtAtCutoff (vẫn đúng 1 số dùng cho netBalance), nhưng
  //  phần HIỂN THỊ ở breakdown bên dưới tách riêng 2 dòng này, không còn gộp chung "Dư nợ thẻ tín
  //  dụng" nữa — để không bị hiểu nhầm là cộng dồn cả phần trước và sau ngày chốt vào làm một.
  const creditStatusAtCutoff = useMemo(
    () => getCreditCardStatus(transactions, creditCardSettings, balanceCutoff, creditLedger),
    [transactions, creditCardSettings, creditLedger, balanceCutoff]
  );
  const creditDebtAtCutoff = creditStatusAtCutoff.current.totalDebt;
  const closedDebtAtCutoff = creditStatusAtCutoff.lastClosed.amount;
  const openDebtAtCutoff = creditDebtAtCutoff - closedDebtAtCutoff;
  const realCash = cumulativeBalance - creditPaymentsToDate;
  const netBalance = realCash - creditDebtAtCutoff;

  // 2 KPI "mượn" từ tab Thẻ tín dụng để xem nhanh ngay ở Tổng quan, KHÔNG tính lại công thức —
  // gọi thẳng đúng hàm getCreditCardStatus dùng chung với tab "Thẻ tín dụng" nên luôn khớp nhau.
  const creditStatus = useMemo(
    () => getCreditCardStatus(transactions, creditCardSettings, todayISO(), creditLedger),
    [transactions, creditCardSettings, creditLedger]
  );
  // Số ngày còn lại tới ngày chốt sao kê + hạn thanh toán DỰ KIẾN của kỳ hiện tại (chốt sao kê
  // + số ngày ân hạn) — hiển thị ở 2 dòng breakdown của thẻ "Phát sinh kỳ này", giống hệt cách
  // tính ở tab "Thẻ tín dụng" (xem comment "currentDueDate" trong CreditCardTab) để 2 nơi luôn khớp nhau.
  const creditCloseDays = daysFromToday(creditStatus.current.closingDate);
  const creditCurrentDueDate = useMemo(() => {
    const [y, m, d] = creditStatus.current.closingDate.split("-").map(Number);
    return localISODate(new Date(y, m - 1, d + (creditCardSettings.graceDays || 0)));
  }, [creditStatus.current.closingDate, creditCardSettings.graceDays]);

  const mb = budgets[month] || { total: null, categories: {} };

  // Phân bổ dòng tiền ra theo danh mục (lv1) — dùng SỐ NGÂN SÁCH đã đặt cho từng danh mục
  // (không phải số đã chi thực tế), cộng thêm "Chưa phân bổ" (thu nhập chưa được gán vào ngân sách nào).
  const byCategory = useMemo(() => {
    const budgetedCats = mb.categories || {};
    const totalBudgeted = Object.values(budgetedCats).reduce((s, v) => s + v, 0);
    // SAU (mới): dùng "Chưa phân bổ" LŨY KẾ (kiểu YNAB, xem computeCumulativeUnallocated) làm
    // mẫu số + lát cắt "Chưa phân bổ", thay vì chỉ so với thu nhập của riêng tháng này.
    // Nếu số lũy kế đang ÂM (đã lập ngân sách vượt quá số tiền sẵn có), không cộng thêm lát cắt
    // "Chưa phân bổ" nữa — phần vượt đó được thể hiện riêng ở badge "Ngân sách vượt thu nhập".
    const denom = cumulativeUnallocated > 0 ? totalBudgeted + cumulativeUnallocated : totalBudgeted;
    const list = Object.entries(budgetedCats).map(([name, value], i) => ({
      name, value, color: colorFor(name, i, CP), pct: denom ? Math.round((value / denom) * 100) : 0,
    }));
    if (cumulativeUnallocated > 0) {
      list.push({ name: "Chưa phân bổ", value: cumulativeUnallocated, color: "#C9C4AE", pct: denom ? Math.round((cumulativeUnallocated / denom) * 100) : 0 });
    }
    list.sort((a, b) => b.value - a.value);
    return list;
  }, [mb, cumulativeUnallocated, CP]);

  // Xếp hạng danh mục chi tiêu — dạng PHÂN CẤP: cấp 1 là danh mục (tổng toàn bộ chi tiêu
  // của danh mục đó), bấm vào để mở rộng xem cấp 2 (từng chi tiết bên trong danh mục đó).
  // Cả 2 cấp đều được sắp xếp giảm dần theo số tiền.
  const byCategoryDrill = useMemo(() => {
    const map = {};
    txMonth.filter((t) => t.type === "expense").forEach((t) => {
      const amt = budgetAmountOf(t);
      if (!map[t.category]) map[t.category] = { name: t.category, value: 0, color: colorFor(t.category), subs: {} };
      map[t.category].value += amt;
      const sub = t.subcategory || "Khác";
      map[t.category].subs[sub] = (map[t.category].subs[sub] || 0) + amt;
    });
    return Object.values(map)
      .map((c) => ({
        ...c,
        subs: Object.entries(c.subs)
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value),
      }))
      .sort((a, b) => b.value - a.value);
  }, [txMonth]);
  const [expandedRankCats, setExpandedRankCats] = useState(() => new Set());
  const toggleRankCat = (name) =>
    setExpandedRankCats((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  // Khi đổi tháng, thu gọn lại từ đầu — tránh giữ trạng thái mở rộng của danh mục thuộc tháng cũ.
  useEffect(() => { setExpandedRankCats(new Set()); }, [month]);

  // So sánh hạn mức ngân sách với số tiền đã chi thực tế, theo từng danh mục đã đặt hạn mức
    const budgetVsActual = useMemo(() => {
    const spentMap = {};
    txMonth.filter((t) => t.type === "expense").forEach((t) => { spentMap[t.category] = (spentMap[t.category] || 0) + budgetAmountOf(t); });
    const list = Object.entries(mb.categories).map(([name, budget]) => ({
      name,
      "Hạn mức": budget,
      "Đã chi": spentMap[name] || 0,
    }));
    // Sắp lại theo mức độ CẦN CHÚ Ý, không theo thứ tự nhập liệu nữa:
    //  rank 0 = VƯỢT ngân sách (đã chi > hạn mức)        -> đưa lên ĐẦU, cần xử lý gấp
    //  rank 1 = còn dư ngân sách (đã chi < hạn mức)       -> ở GIỮA
    //  rank 2 = đã chi ĐỦ/HẾT đúng hạn mức (đã chi >= hạn mức, không còn dư) -> đưa xuống CUỐI
    // Trong cùng 1 nhóm, giữ nguyên thứ tự tương đối ban đầu (theo chỉ số i).
    const rankOf = (d) => {
      if (d["Đã chi"] > d["Hạn mức"]) return 0;
      if (d["Hạn mức"] > 0 && d["Đã chi"] >= d["Hạn mức"]) return 2;
      return 1;
    };
    return list
      .map((d, i) => ({ d, i, rank: rankOf(d) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.d);
  }, [txMonth, mb]);
  const budgetChartMax = useMemo(
    () => niceMax(budgetVsActual.reduce((m, d) => Math.max(m, d["Hạn mức"], d["Đã chi"]), 0)),
    [budgetVsActual]
  );
  // TRƯỚC (cũ): unallocatedBudget = totalIncome(tháng này) − totalCatBudget(tháng này).
  // SAU (mới): dùng thẳng số "Chưa phân bổ" LŨY KẾ được App tính sẵn và truyền xuống —
  // xem computeCumulativeUnallocated ở đầu file để biết công thức đầy đủ.
  const unallocatedBudget = cumulativeUnallocated;
  const budgetColWidth = 100; // độ rộng ước lượng cho 1 danh mục (2 cột Hạn mức/Đã chi + nhãn)
  const budgetChartWidth = Math.max(budgetVsActual.length * budgetColWidth, budgetColWidth * 5);

  const byDay = useMemo(() => {
    const days = {};
    txMonth.forEach((t) => {
      const d = t.date.slice(8, 10);
      days[d] = days[d] || { day: d, thu: 0, chi: 0 };
      if (t.type === "income") days[d].thu += t.amount; else days[d].chi += budgetAmountOf(t);
    });
    return Object.values(days).sort((a, b) => a.day.localeCompare(b.day));
  }, [txMonth]);

  // Trên "app": biểu đồ theo ngày cuộn ngang được, mặc định cuộn tới sát mép PHẢI để
  // luôn hiện đúng 7 ngày gần nhất tính từ hôm nay trước (các ngày đã sắp xếp tăng dần
  // nên ngày mới nhất luôn nằm ở bên phải cùng); cuộn sang trái để xem lại các ngày cũ hơn.
  const dayChartScrollRef = useRef(null);
  useEffect(() => {
    if (mobile && dayChartScrollRef.current) {
      dayChartScrollRef.current.scrollLeft = dayChartScrollRef.current.scrollWidth;
    }
  }, [mobile, byDay, month]);
  const dayChartWidth = Math.max(byDay.length * chartUI.dayColWidth, chartUI.dayColWidth * 7);

  // Khoá chiều cao của thẻ "Xếp hạng danh mục chi tiêu" đúng bằng chiều cao THẬT của thẻ
  // biểu đồ tròn bên cạnh (đo bằng ResizeObserver, cập nhật lại mỗi khi nội dung/kích thước
  // đổi) — để khung ngoài luôn bằng nhau, còn phần cuộn bên trong bị giới hạn cứng theo pixel
  // đó (không tự phình ra theo số lượng dòng như CSS grid auto-size vẫn làm).
  const pieCardRef = useRef(null);
  const [pieCardHeight, setPieCardHeight] = useState(null);
  useEffect(() => {
    const el = pieCardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // Khi tab này bị ẩn bằng display:none (chuyển sang tab khác nhưng vẫn giữ mounted),
        // trình duyệt báo chiều cao = 0 — bỏ qua giá trị 0 này, chỉ giữ lại chiều cao THẬT
        // gần nhất đã đo được, để khi quay lại tab "Tổng quan" không bị "quên" mất chiều cao
        // cũ trong khoảnh khắc trước khi layout mới kịp đo lại.
        const h = entry.target.offsetHeight;
        if (h > 0) setPieCardHeight(h);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Khi tab "Tổng quan" chuyển từ ẩn (display:none) sang hiện lại, chủ động đo lại ngay
  // (thay vì chỉ trông chờ ResizeObserver, vốn có thể không bắn sự kiện kịp thời trên một số
  // trình duyệt/khung web) — đây chính là điểm khắc phục lỗi "quay lại tab Tổng quan bị tràn
  // danh sách xếp hạng" từng chỉ được sửa ở giao diện "app" mà chưa sửa ở giao diện web.
  useEffect(() => {
    if (!isActive) return;
    const raf = requestAnimationFrame(() => {
      if (pieCardRef.current) setPieCardHeight(pieCardRef.current.offsetHeight);
    });
    return () => cancelAnimationFrame(raf);
  }, [isActive]);

  return (
    <div className="space-y-5">
      {/* Trên bản web: "auto-rows-fr" ép TẤT CẢ các hàng KPI cao bằng nhau (hàng nào có nội
          dung dài nhất — VD hàng có "breakdown" của "Tổng thu nhập tháng" — sẽ quyết định
          chiều cao chung cho mọi hàng), nhìn cân xứng hơn. Trên "app" (mobile) GIỮ NGUYÊN như
          cũ — mỗi thẻ 1 hàng riêng (grid-cols-1) nên không cần và không áp dụng auto-rows-fr.
          8 thẻ KPI xếp 2 dòng x 4 cột — chi tiết đầy đủ về thẻ tín dụng (sổ cái, lịch sử, khả
          năng thanh toán...) vẫn ở tab riêng "Thẻ tín dụng", đây chỉ là 2 ô xem nhanh. */}
      <div className={`grid gap-3 items-stretch ${mobile ? "grid-cols-1" : "grid-cols-4 auto-rows-fr"}`}>
        <KpiCard
          icon={TrendingUp}
          label="Tổng thu nhập tháng"
          value={mfmt(totalIncomeWithCarryOver, hideAmounts)}
          accent={T.green}
          breakdown={
            carryOverBalance !== 0
              ? [
                  { label: carryOverBalance >= 0 ? "Số dư tháng trước" : "Nợ tháng trước", value: mfmt(Math.abs(carryOverBalance), hideAmounts) },
                  { label: "Thu nhập tháng này", value: mfmt(totalIncome, hideAmounts) },
                ]
              : null
          }
        />
        <KpiCard icon={PiggyBank} label={unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"} value={mfmt(Math.abs(unallocatedBudget), hideAmounts)} accent={unallocatedBudget < 0 ? T.rust : T.olive} />
        <KpiCard
          icon={TrendingDown}
          label="Tổng chi tiêu"
          value={mfmt(totalExpenseAll, hideAmounts)}
          accent={T.rust}
          breakdown={
            creditExpenseMonth > 0
              ? [
                  { label: "Tiền mặt + chuyển khoản", value: mfmt(totalExpense, hideAmounts) },
                  { label: "Thẻ tín dụng (chưa trả)", value: mfmt(creditExpenseMonth, hideAmounts) },
                ]
              : null
          }
        />
        <KpiCard
          icon={Wallet}
          label="Số dư tháng này"
          value={mfmt(netBalance, hideAmounts)}
          accent={netBalance >= 0 ? T.green : T.rust}
          breakdown={
            creditDebtAtCutoff !== 0
              ? [
                  { label: "Tiền mặt + tài khoản", value: mfmt(realCash, hideAmounts) },
                  // Tách riêng 2 dòng, KHÔNG gộp chung làm một "Dư nợ thẻ tín dụng" nữa — phần đã
                  // chốt (có hạn trả cụ thể) và phần chưa chốt (mới phát sinh, chưa tới hạn) là 2
                  // khoản nợ khác bản chất, nên hiển thị tách bạch (xem comment closedDebtAtCutoff
                  // / openDebtAtCutoff ở trên). Dùng ĐÚNG tên "Dư nợ cuối kỳ" — khớp tên thẻ KPI
                  // chính ở tab Thẻ tín dụng (không bịa thêm tên khác cho cùng 1 con số), và tô màu
                  // rust khi quá hạn giống hệt accent của thẻ đó.
                  ...(closedDebtAtCutoff !== 0
                    ? [{
                        label: creditStatusAtCutoff.lastClosed.overdue ? "Dư nợ cuối kỳ (quá hạn)" : "Dư nợ cuối kỳ (cần trả)",
                        value: mfmt(-closedDebtAtCutoff, hideAmounts),
                        color: creditStatusAtCutoff.lastClosed.overdue ? T.rust : undefined,
                      }]
                    : []),
                  ...(openDebtAtCutoff !== 0 ? [{ label: "Phát sinh kỳ này (chưa chốt)", value: mfmt(-openDebtAtCutoff, hideAmounts) }] : []),
                ]
              : null
          }
        />
        {walletBalances && (
          <>
            <KpiCard icon={Banknote} label="Tiền mặt hiện có" value={mfmt(walletBalances.cash, hideAmounts)} accent={walletBalances.cash < 0 ? T.rust : T.olive} />
            <KpiCard icon={Landmark} label="Tiền trong tài khoản" value={mfmt(walletBalances.bank, hideAmounts)} accent={walletBalances.bank < 0 ? T.rust : T.green} />
          </>
        )}
        <KpiCard
          icon={TrendingUp}
          label="Phát sinh kỳ này (chưa chốt)"
          value={mfmt(creditStatus.current.spendThisCycle, hideAmounts)}
          accent={T.sage}
          breakdown={[
            { label: "Chốt sao kê", value: `${formatDateVN(creditStatus.current.closingDate)} (${creditCloseDays <= 0 ? "hôm nay" : `còn ${creditCloseDays} ngày`})` },
            { label: "Hạn thanh toán (dự kiến)", value: formatDateVN(creditCurrentDueDate) },
          ]}
        />
        <KpiCard
          icon={CreditCard}
          label="Hạn mức còn lại"
          value={creditStatus.current.limit != null ? mfmt(creditStatus.current.available, hideAmounts) : "Không giới hạn"}
          accent={creditStatus.current.limit != null && creditStatus.current.available < 0 ? T.rust : T.sage}
        />
      </div>

      <div className="rounded-2xl bg-white p-4">
        <h3 className="text-sm font-medium mb-2" style={{ color: T.ink }}>Thu / chi theo ngày</h3>
        {byDay.length === 0 ? (
          <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu tháng này.</p>
        ) : mobile ? (
          <>
            {/* chú thích màu đặt cố định bên ngoài vùng cuộn ngang — vì <Legend> của Recharts sẽ
                canh giữa theo TOÀN BỘ chiều rộng biểu đồ (gồm cả phần đã cuộn qua), nên mặc định
                cuộn về bên phải sẽ làm nó bị khuất khỏi màn hình */}
            <div className="flex items-center gap-4 mb-2">
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.green }} /> Thu nhập
              </span>
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.olive }} /> Chi tiêu
              </span>
            </div>
            <div ref={dayChartScrollRef} style={{ width: "100%", height: chartUI.chartHeight, overflowX: "auto" }}>
              <BarChart
                data={byDay}
                width={dayChartWidth}
                height={chartUI.chartHeight}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="day" tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} />
                <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Bar dataKey="thu" name="Thu nhập" fill={CT.green} radius={[4, 4, 0, 0]} />
                <Bar dataKey="chi" name="Chi tiêu" fill={CT.olive} radius={[4, 4, 0, 0]} />
              </BarChart>
            </div>
          </>
        ) : (
          <div style={{ width: "100%", height: chartUI.chartHeight }}>
            <ResponsiveContainer>
              <BarChart data={byDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="day" tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} />
                <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Legend wrapperStyle={{ fontSize: chartUI.legendFont, color: CT.muted }} />
                <Bar dataKey="thu" name="Thu nhập" fill={CT.green} radius={[4, 4, 0, 0]} />
                <Bar dataKey="chi" name="Chi tiêu" fill={CT.olive} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={`grid gap-4 ${mobile ? "grid-cols-1" : "grid-cols-2"}`}>
        <div className="rounded-2xl bg-white p-4" ref={pieCardRef}>
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Phân bổ dòng tiền ra theo danh mục</h3>
            <span
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
              style={{
                color: unallocatedBudget < 0 ? T.rust : T.green,
                background: unallocatedBudget < 0 ? T.rustSoft : T.greenSoft,
              }}
            >
              {unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}:
              <span className="font-semibold">{mfmt(Math.abs(unallocatedBudget), hideAmounts)}</span>
            </span>
          </div>
          {byCategory.length === 0 ? (
            <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu dòng tiền tháng này.</p>
          ) : (
            <>
              <div style={{ width: "100%", height: chartUI.pieHeight }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={byCategory}
                      dataKey="value"
                      nameKey="name"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={2}
                      label={(props) => {
                        const { cx, cy, outerRadius: r, index } = props;
                        const positions = buildPieLabelPositions(byCategory, cx, cy, r);
                        const item = positions[index];
                        if (!item) return null;
                        const isRight = item.side === "right";
                        const bendX = isRight ? item.x - 8 : item.x + 8;
                        return (
                          <g>
                            <polyline
                              points={`${item.anchorX},${item.anchorY} ${item.elbowX},${item.elbowY} ${bendX},${item.y} ${item.x},${item.y}`}
                              fill="none"
                              stroke={item.color}
                              strokeWidth={1}
                            />
                            <text
                              x={item.x + (isRight ? 4 : -4)}
                              y={item.y}
                              textAnchor={isRight ? "start" : "end"}
                              dominantBaseline="central"
                              fontSize={chartUI.pctFont}
                              fill={CT.muted}
                            >
                              {`${item.pct}%`}
                            </text>
                          </g>
                        );
                      }}
                      labelLine={false}
                    >
                      {byCategory.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name, props) => [`${mfmt(value, hideAmounts)} • ${props.payload.pct}%`, props.payload.name]}
                      contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }}
                      itemStyle={{ color: T.ink }}
                      labelStyle={{ color: T.muted }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className={`grid gap-x-6 gap-y-2 mt-3 pt-3 ${mobile ? "grid-cols-1" : "grid-cols-2"}`} style={{ borderTop: `1px solid ${T.border}` }}>
                {byCategory.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                    <span className="truncate" style={{ color: T.ink }}>{c.name}</span>
                    <span className="ml-auto pl-2 shrink-0 tabular-nums" style={{ color: T.muted }}>{mfmt(c.value, hideAmounts)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div
          className="rounded-2xl bg-white p-4 flex flex-col"
          style={pieCardHeight ? { height: pieCardHeight } : undefined}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Xếp hạng danh mục chi tiêu</h3>
            {byCategoryDrill.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setExpandedRankCats((prev) =>
                    prev.size === byCategoryDrill.length ? new Set() : new Set(byCategoryDrill.map((c) => c.name))
                  )
                }
                className="text-xs font-medium shrink-0"
                style={{ color: T.sage }}
              >
                {expandedRankCats.size === byCategoryDrill.length ? "Thu gọn tất cả" : "Mở rộng tất cả"}
              </button>
            )}
          </div>
          <div
            className="flex flex-col gap-4 overflow-y-auto pr-1 flex-1"
            style={{ minHeight: 0, justifyContent: byCategoryDrill.length > 0 ? "flex-start" : "flex-start" }}
          >
            {byCategoryDrill.map((c) => {
              const pct = totalExpense ? Math.round((c.value / totalExpense) * 100) : 0;
              const isOpen = expandedRankCats.has(c.name);
              return (
                <div key={c.name}>
                  <button type="button" onClick={() => toggleRankCat(c.name)} className="w-full text-left">
                    <div className="flex items-center gap-2 mb-1.5">
                      {isOpen ? <ChevronDown size={13} style={{ color: T.muted, flexShrink: 0 }} /> : <ChevronRight size={13} style={{ color: T.muted, flexShrink: 0 }} />}
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                      <span className="text-sm flex-1 truncate font-medium" style={{ color: T.ink }}>{c.name}</span>
                      <span className="text-xs font-medium shrink-0" style={{ color: T.muted }}>{pct}%</span>
                      <span className="text-sm font-medium shrink-0" style={{ color: T.ink }}>{mfmt(c.value, hideAmounts)}</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ background: T.page }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: c.color }} />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="mt-3 pl-4 space-y-3" style={{ borderLeft: `2px solid ${T.border}` }}>
                      {c.subs.map((s) => {
                        const subPct = c.value ? Math.round((s.value / c.value) * 100) : 0;
                        return (
                          <div key={s.name} className="pl-3">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="text-xs flex-1 truncate" style={{ color: T.muted }}>{s.name}</span>
                              <span className="text-xs font-medium shrink-0" style={{ color: T.ink }}>{mfmt(s.value, hideAmounts)}</span>
                            </div>
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: T.page }}>
                              <div className="h-full rounded-full" style={{ width: `${subPct}%`, background: c.color, opacity: 0.55 }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {byCategoryDrill.length === 0 && <p className="text-sm" style={{ color: T.muted }}>Chưa có dữ liệu.</p>}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4">
        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
          <h3 className="text-sm font-medium" style={{ color: T.ink }}>Ngân sách so với thực chi — {monthLabel(month)}</h3>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              color: unallocatedBudget < 0 ? T.rust : T.green,
              background: unallocatedBudget < 0 ? T.rustSoft : T.greenSoft,
            }}
          >
            {unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}:
            <span className="font-semibold">{mfmt(Math.abs(unallocatedBudget), hideAmounts)}</span>
          </span>
        </div>
        {budgetVsActual.length === 0 ? (
          <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa đặt hạn mức ngân sách cho danh mục nào trong tháng này.</p>
        ) : mobile ? (
          <>
            {/* Chú thích màu đặt CỐ ĐỊNH bên ngoài vùng cuộn ngang — vì <Legend> của Recharts sẽ
                canh giữa theo TOÀN BỘ chiều rộng biểu đồ (gồm cả phần đã cuộn qua), nên nếu để
                bên trong nó sẽ bị khuất khỏi màn hình. */}
            <div className="flex items-center gap-4 mb-2">
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.sage }} /> Hạn mức
              </span>
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.rust }} /> Đã chi
              </span>
            </div>
            <div style={{ width: "100%", height: chartUI.chartHeight, overflowX: "auto" }}>
              <BarChart
                data={budgetVsActual}
                width={budgetChartWidth}
                height={chartUI.chartHeight}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="name" tick={{ fontSize: chartUI.categoryAxisFont, fill: CT.muted }} interval={0} angle={chartUI.xAngle} textAnchor="end" height={chartUI.xHeight} />
                <YAxis width={44} domain={[0, budgetChartMax]} tick={{ fontSize: chartUI.axisFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Bar dataKey="Hạn mức" fill={CT.sage} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Hạn mức" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
                <Bar dataKey="Đã chi" fill={CT.rust} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Đã chi" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.rust, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
              </BarChart>
            </div>
          </>
        ) : (
          <div style={{ width: "100%", height: chartUI.chartHeight }}>
            <ResponsiveContainer>
              <BarChart data={budgetVsActual} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="name" tick={{ fontSize: chartUI.categoryAxisFont, fill: CT.muted }} interval={0} angle={chartUI.xAngle} textAnchor="end" height={chartUI.xHeight} />
                <YAxis width={44} domain={[0, budgetChartMax]} tick={{ fontSize: chartUI.axisFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Legend wrapperStyle={{ fontSize: chartUI.legendFont, color: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                <Bar dataKey="Hạn mức" fill={CT.sage} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Hạn mức" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
                <Bar dataKey="Đã chi" fill={CT.rust} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Đã chi" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.rust, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <WeekdaySpendingCard transactions={transactions} categories={categories} month={month} hideAmounts={hideAmounts} viewMode={mobile ? "app" : "web"} theme={theme} />
    </div>
  );
}

// ---------- Tab "Thẻ tín dụng" (tách riêng khỏi Tổng quan) ----------
// Gồm: KPI dư nợ theo kỳ (giống cách app ngân hàng hiển thị "Dư nợ cuối kỳ" / "Dư nợ hiện
// tại"), khối "Khả năng thanh toán" (so sánh dư nợ với tiền mặt + tài khoản thật đang có), form
// cài đặt thẻ, form ghi sổ cái (trả nợ / hoàn tiền / điều chỉnh) và lịch sử riêng của thẻ (hợp
// nhất giao dịch quẹt thẻ + sổ cái). Xem giải thích đầy đủ cơ chế ở khối comment "THẺ TÍN DỤNG"
// phía trên hàm getCreditCardStatus.
function CreditCardTab({
  transactions, creditCardSettings, onUpsertCreditCardSettings,
  creditLedger, onAddCreditLedgerEntry, onDeleteCreditLedgerEntry, onPayCreditTransactions,
  onUpdateCreditPayment, onUpdateCreditLedgerEntry,
  walletBalances, hideAmounts, month, viewMode = "web",
}) {
  const mobile = viewMode === "app";
  const fieldStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const digitsOnly = (v) => v.replace(/\D/g, "");

  // ---------- Cài đặt thẻ (hạn mức / ngày chốt sao kê / số ngày ân hạn) ----------
  const [editingSettings, setEditingSettings] = useState(false);
  const [draft, setDraft] = useState({ limit: "", closingDay: "16", graceDays: "25" });
  const startEditSettings = () => {
    setDraft({
      limit: creditCardSettings.limit == null ? "" : String(creditCardSettings.limit),
      closingDay: String(creditCardSettings.closingDay),
      graceDays: String(creditCardSettings.graceDays),
    });
    setEditingSettings(true);
  };
  const saveSettings = () => {
    const closingDay = Math.min(31, Math.max(1, Number(draft.closingDay) || 16));
    const graceDays = Math.max(0, Number(draft.graceDays) || 0);
    const limit = draft.limit === "" ? null : Math.max(0, Number(draft.limit) || 0);
    onUpsertCreditCardSettings({ limit, closingDay, graceDays });
    setEditingSettings(false);
  };

  const status = useMemo(
    () => getCreditCardStatus(transactions, creditCardSettings, todayISO(), creditLedger),
    [transactions, creditCardSettings, creditLedger]
  );
  const { current, lastClosed } = status;
  const closeDays = daysFromToday(current.closingDate);
  const dueDays = daysFromToday(lastClosed.dueDate);
  // Hạn thanh toán DỰ KIẾN của kỳ hiện tại (chưa chốt) = ngày chốt sao kê của kỳ này + số ngày
  // ân hạn. Dùng cho thẻ "Dư nợ cuối kỳ" khi chưa có dư nợ đã chốt nhưng kỳ này đã có phát sinh.
  const currentDueDate = useMemo(() => {
    const [y, m, d] = current.closingDate.split("-").map(Number);
    return localISODate(new Date(y, m - 1, d + (creditCardSettings.graceDays || 0)));
  }, [current.closingDate, creditCardSettings.graceDays]);
  const currentDueDays = daysFromToday(currentDueDate);

  const debtTotal = current.totalDebt;
  const bankBalance = walletBalances?.bank ?? 0;

  // ---------- KPI "Dư nợ cuối kỳ": hạn thanh toán + đếm ngược ----------
  // - Đã có dư nợ cuối kỳ (kỳ trước đã chốt, chưa trả hết): hiện hạn thanh toán THẬT của kỳ đã chốt
  //   (lastClosed.dueDate) và số ngày còn lại / quá hạn.
  // - Chưa có dư nợ cuối kỳ nhưng kỳ này đã có phát sinh: hiện hạn thanh toán DỰ KIẾN (ngày chốt
  //   sao kê + ân hạn) và số ngày còn lại, để biết trước khoản phát sinh phải trả chậm nhất khi nào.
  // - Không còn gì phải trả (đã thanh toán hết, kỳ này chưa phát sinh gì): ẩn dòng này.
  const dueBreakdown = useMemo(() => {
    if (lastClosed.amount > 0) {
      return [
        { label: "Hạn thanh toán", value: formatDateVN(lastClosed.dueDate) },
        { label: lastClosed.overdue ? "Quá hạn" : "Còn lại", value: `${Math.abs(dueDays)} ngày` },
      ];
    }
    if (current.spendThisCycle > 0) {
      return [
        { label: "Hạn thanh toán (dự kiến)", value: formatDateVN(currentDueDate) },
        { label: currentDueDays < 0 ? "Quá hạn" : "Còn lại", value: `${Math.abs(currentDueDays)} ngày` },
      ];
    }
    return null;
  }, [lastClosed.amount, lastClosed.dueDate, lastClosed.overdue, dueDays, current.spendThisCycle, currentDueDate, currentDueDays]);

  // Thêm dòng "Đã trừ hoàn tiền" (hoàn tiền thuộc kỳ vừa chốt đã được trừ vào dư nợ cuối kỳ) để thấy
  // tiền hoàn đã đi vào đâu.
  const closedBreakdown = useMemo(() => {
    const rows = dueBreakdown ? [...dueBreakdown] : [];
    if (lastClosed.refundApplied > 0) rows.push({ label: "Đã trừ hoàn tiền", value: `−${mfmt(lastClosed.refundApplied, hideAmounts)}` });
    return rows.length > 0 ? rows : null;
  }, [dueBreakdown, lastClosed.refundApplied, hideAmounts]);

  // ---------- KPI "Khả năng thanh toán" = Tiền trong tài khoản / Dư nợ cuối kỳ ----------
  // Thẻ tín dụng chỉ trả bằng chuyển khoản nên tử số là TIỀN TRONG TÀI KHOẢN (không tính tiền mặt).
  // Chưa có dư nợ cuối kỳ (mẫu số = 0) thì chưa có gì để so sánh → hiện "—".
  const closedForRatio = Math.max(0, lastClosed.amount);
  const payRatio = closedForRatio > 0 ? bankBalance / closedForRatio : null;
  const ratioOk = payRatio != null && payRatio >= 1;

  // ---------- Chức năng thẻ: Thanh toán (theo từng giao dịch) / Hoàn tiền ----------
  const [fnTab, setFnTab] = useState("pay"); // "pay" | "refund"
  const isPayMode = fnTab === "pay";
  const fnPanelRef = useRef(null);
  // Đang SỬA 1 bản ghi thanh toán / hoàn tiền trong Lịch sử thẻ? { kind: "payment" | "refund", id }.
  // Khoản QUẸT THẺ không sửa ở đây — sửa ở tab Ghi chép thu chi.
  const [editing, setEditing] = useState(null);
  const editingPayEntry = editing && editing.kind === "payment" ? (creditLedger || []).find((e) => e.id === editing.id) || null : null;
  // Bản ghi đang sửa không còn (VD vừa bị xoá) → thoát chế độ sửa.
  useEffect(() => {
    if (editing && !(creditLedger || []).some((e) => e.id === editing.id)) setEditing(null);
  }, [creditLedger, editing]);

  // { [txId]: số tiền MUỐN TRẢ đợt này } — KHÔNG bắt buộc bằng "remaining" (phần còn nợ) của giao
  // dịch đó, cho phép TRẢ MỘT PHẦN (xem planCreditPayment). Tick chọn 1 giao dịch mặc định điền sẵn
  // full phần còn nợ (giữ nguyên trải nghiệm cũ "tick = trả hết"); người dùng có thể SỬA số xuống
  // thấp hơn ngay trong danh sách để trả một phần.
  const [selectedAmounts, setSelectedAmounts] = useState({});
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [payDate, setPayDate] = useState(todayISO());
  const [payNote, setPayNote] = useState("");
  const [confirmPayOpen, setConfirmPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [refundDate, setRefundDate] = useState(todayISO());
  const [refundAmount, setRefundAmount] = useState("");
  const [refundNote, setRefundNote] = useState("");
  const [submittingRefund, setSubmittingRefund] = useState(false);

  // KẾ HOẠCH thanh toán (cùng hàm với lúc lưu): giao dịch có thể chọn (kèm phần còn nợ "remaining"),
  // tổng tiền, TIỀN HOÀN được tự động trừ, số tiền thật phải chuyển khoản. Khi đang SỬA 1 bản ghi
  // thanh toán thì tính như thể bản ghi đó chưa tồn tại (các giao dịch của nó hiện lại trong danh
  // sách, đã tick sẵn đúng số tiền bản ghi đó đã góp).
  const plan = useMemo(
    () =>
      planCreditPayment({
        transactions, ledger: creditLedger, settings: creditCardSettings, today: todayISO(),
        txAmounts: selectedAmounts, excludeEntryId: editingPayEntry ? editingPayEntry.id : null, bankBalance,
      }),
    [transactions, creditLedger, creditCardSettings, selectedAmounts, editingPayEntry, bankBalance]
  );
  const payableTx = plan.payable; // mỗi item có thêm "remaining" = phần còn nợ của riêng giao dịch đó
  const selectedPayable = plan.selected; // mỗi item có thêm "payAmount" = số tiền đợt này ĐÃ CLAMP
  const payTotal = plan.gross;
  const refundUsed = plan.refundUsed;
  const payTransfer = plan.transfer;
  const allSelected = payableTx.length > 0 && payableTx.every((t) => String(t.id) in selectedAmounts);
  const insufficientForPay = payTransfer > plan.bankAvailable;
  // Số giao dịch sẽ được trả HẾT đợt này (payAmount == remaining, chuyển hẳn sang "Chuyển khoản")
  // so với số giao dịch chỉ trả MỘT PHẦN (payAmount < remaining, vẫn còn nợ thẻ sau đợt này) — dùng
  // để ghi rõ trong hộp thoại xác nhận, tránh hiểu nhầm là mọi giao dịch đã chọn đều hết nợ.
  const fullyPaidCount = selectedPayable.filter((t) => t.payAmount >= t.remaining).length;
  const partiallyPaidCount = selectedPayable.length - fullyPaidCount;
  // Thanh toán mới phải từ ngày chốt sao kê trở đi; khi SỬA bản ghi cũ thì chỉ cần không ở tương lai.
  const payDateValid = !!payDate && payDate <= todayISO() && (!!editingPayEntry || payDate >= lastClosed.end);
  const canPay = selectedPayable.length > 0 && !insufficientForPay && payDateValid && !paying;
  // Tick chọn 1 giao dịch: mặc định điền full phần còn nợ (remaining) — giữ nguyên trải nghiệm cũ
  // "tick = trả hết"; bỏ tick thì xoá khỏi map. Sửa số tiền của 1 dòng đã chọn: xem setAmountFor.
  const toggleSelected = (t) => setSelectedAmounts((prev) => {
    const key = String(t.id);
    if (key in prev) { const next = { ...prev }; delete next[key]; return next; }
    return { ...prev, [key]: t.remaining };
  });
  const toggleAll = () => {
    if (allSelected) { setSelectedAmounts({}); return; }
    const next = {};
    payableTx.forEach((t) => { next[String(t.id)] = t.remaining; });
    setSelectedAmounts(next);
  };
  // Đổi số tiền muốn trả cho 1 giao dịch ĐÃ CHỌN — cho phép nhập thấp hơn "remaining" để TRẢ MỘT
  // PHẦN; planCreditPayment sẽ tự CLAMP về [0, remaining] nên không cần validate ở đây.
  const setAmountFor = (id, rawAmount) => setSelectedAmounts((prev) => ({ ...prev, [String(id)]: rawAmount }));

  const resetPayForm = () => { setSelectedAmounts({}); setDropdownOpen(false); setPayNote(""); setPayDate(todayISO()); };
  const resetRefundForm = () => { setRefundAmount(""); setRefundNote(""); setRefundDate(todayISO()); };
  const cancelEdit = () => { setEditing(null); resetPayForm(); resetRefundForm(); };
  // Bấm nút sửa ở Lịch sử thẻ → nạp bản ghi vào panel "Chức năng thẻ" để sửa.
  const startEditEntry = (entryId) => {
    const entry = (creditLedger || []).find((e) => e.id === entryId);
    if (!entry) return;
    if (entry.type === "payment") {
      const parsed = parseCreditPaymentNote(entry.note);
      if (parsed.txAmounts.length === 0) return; // bản ghi trả nợ kiểu cũ (không gắn giao dịch) — chỉ xoá được
      resetRefundForm();
      // amount=null (bản ghi cũ trước khi có cơ chế trả 1 phần) → coi như đã góp TRỌN giao dịch đó.
      const amounts = {};
      parsed.txAmounts.forEach(({ id, amount }) => {
        const tx = transactions.find((t) => String(t.id) === String(id));
        amounts[String(id)] = amount != null ? amount : (tx ? tx.amount : 0);
      });
      setSelectedAmounts(amounts);
      setPayDate(entry.date);
      setPayNote(parsed.userNote);
      setDropdownOpen(false);
      setFnTab("pay");
      setEditing({ kind: "payment", id: entryId });
    } else if (entry.type === "cashback") {
      resetPayForm();
      setRefundDate(entry.date);
      setRefundAmount(String(entry.amount));
      setRefundNote(entry.note || "");
      setFnTab("refund");
      setEditing({ kind: "refund", id: entryId });
    } else return;
    fnPanelRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  };

  const confirmPay = async () => {
    if (!canPay) return;
    setPaying(true);
    try {
      const payload = {
        txAmounts: Object.fromEntries(selectedPayable.map((t) => [String(t.id), t.payAmount])),
        date: payDate, note: payNote.trim(),
      };
      const ok = editingPayEntry
        ? await onUpdateCreditPayment({ entryId: editingPayEntry.id, ...payload })
        : await onPayCreditTransactions(payload);
      setConfirmPayOpen(false);
      if (ok) { setEditing(null); resetPayForm(); }
    } catch (err) {
      // Bắt mọi lỗi bất ngờ (kể cả lỗi lập trình) để nút KHÔNG kẹt mãi ở "Đang xử lý..." — nếu
      // không, người dùng sẽ phải tự tải lại trang và không rõ vì sao giao dịch chưa được ghi nhận.
      alert(`Có lỗi xảy ra khi thanh toán, chưa ghi nhận được: ${err?.message || err}`);
    } finally {
      setPaying(false);
    }
  };

  // Hoàn tiền: ghi vào SỔ CÁI thẻ (cashback) — là tiền có trong thẻ: tăng hạn mức khả dụng ngay từ
  // ngày hoàn tiền và tự trừ vào dư nợ cuối kỳ khi chốt sao kê (không cộng thẳng vào tài khoản).
  const refundNum = Number(refundAmount) || 0;
  const canRefund = refundNum > 0 && !!refundDate && !submittingRefund;
  const submitRefund = async (e) => {
    e.preventDefault();
    if (!canRefund) return;
    setSubmittingRefund(true);
    if (editing && editing.kind === "refund") {
      await onUpdateCreditLedgerEntry(editing.id, { date: refundDate, amount: refundNum, note: refundNote.trim() });
    } else {
      await onAddCreditLedgerEntry({ type: "cashback", date: refundDate, amount: refundNum, note: refundNote });
    }
    setSubmittingRefund(false);
    setEditing(null);
    resetRefundForm();
  };

  // ---------- Lịch sử thẻ: lọc theo THÁNG đang chọn + tìm kiếm + khoảng ngày + xuất CSV ----------
  const [histSearch, setHistSearch] = useState("");
  const [histFrom, setHistFrom] = useState("");
  const [histTo, setHistTo] = useState("");
  const [histType, setHistType] = useState("all"); // "all" | "charge" | "payment" | "cashback"
  const [confirmDeleteLedgerId, setConfirmDeleteLedgerId] = useState(null);
  useEffect(() => { setHistFrom(""); setHistTo(""); setHistSearch(""); }, [month]);
  const histMaxDate = useMemo(() => { const end = monthEnd(month); const today = todayISO(); return end < today ? end : today; }, [month]);

  // Lịch sử hợp nhất: Quẹt thẻ (transactions) + Thanh toán/Hoàn tiền/Điều chỉnh (sổ cái).
  // Khoản quẹt thẻ ĐÃ thanh toán (creditPaid) vẫn nằm trong lịch sử nhưng đổi nhãn thành "Chuyển khoản".
  const historyRows = useMemo(() => {
    const charges = transactions
      .filter((t) => t.paymentMethod === "credit" && t.type === "expense")
      .map((t) => ({
        id: `tx-${t.id}`,
        kind: t.creditPaid ? "charge_paid" : (t.creditPaidAmount || 0) > 0 ? "charge_partial" : "charge",
        date: t.date, amount: t.amount,
        label: t.category, sub: t.subcategory, sourceId: t.id,
        creditPaidAmount: t.creditPaidAmount || 0,
      }));
    const ledgerRows = (creditLedger || []).map((e) => {
      const parsed = e.type === "payment" ? parseCreditPaymentNote(e.note) : null;
      const text = parsed ? parsed.text : e.note;
      const fallback = e.type === "payment" ? "Thanh toán thẻ tín dụng" : e.type === "cashback" ? "Hoàn tiền" : "Điều chỉnh";
      // Sửa được: bản ghi THANH TOÁN theo giao dịch (có id giao dịch đính kèm) và HOÀN TIỀN.
      // Quẹt thẻ sửa ở tab Ghi chép thu chi; trả nợ kiểu cũ / điều chỉnh chỉ xoá được.
      const editable = e.type === "cashback" || (parsed != null && parsed.txIds.length > 0);
      return { id: `ledger-${e.id}`, kind: e.type, date: e.date, amount: e.amount, label: text || fallback, sourceId: e.id, editable };
    });
    return [...charges, ...ledgerRows].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  }, [transactions, creditLedger]);

  const histSearchTrimmed = histSearch.trim();
  const histSearchNormalized = normalizeSearchVN(histSearchTrimmed);
  const histSearchDigits = histSearchTrimmed.replace(/\D/g, "");
  const filteredHistory = useMemo(
    () =>
      historyRows.filter((r) => {
        if (!r.date.startsWith(month)) return false;
        if (histType === "charge" && r.kind !== "charge" && r.kind !== "charge_paid" && r.kind !== "charge_partial") return false;
        if (histType === "payment" && r.kind !== "payment") return false;
        if (histType === "cashback" && r.kind !== "cashback") return false;
        if (histFrom && r.date < histFrom) return false;
        if (histTo && r.date > histTo) return false;
        if (!histSearchNormalized) return true;
        const textMatch =
          normalizeSearchVN(r.label).includes(histSearchNormalized) ||
          normalizeSearchVN(r.sub || "").includes(histSearchNormalized);
        const amountMatch = histSearchDigits.length > 0 && String(Math.abs(r.amount)).includes(histSearchDigits);
        return textMatch || amountMatch;
      }),
    [historyRows, month, histType, histFrom, histTo, histSearchNormalized, histSearchDigits]
  );

  const KIND_META = {
    charge: { label: "Quẹt thẻ", csv: "Quẹt thẻ", bg: T.rustSoft, fg: T.rust },
    charge_paid: { label: "Chuyển khoản", csv: "Quẹt thẻ (đã thanh toán chuyển khoản)", bg: T.greenSoft, fg: T.green },
    charge_partial: { label: "Đã trả 1 phần", csv: "Quẹt thẻ (đã thanh toán một phần)", bg: T.sageSoft, fg: T.sage },
    payment: { label: "Thanh toán", csv: "Thanh toán", bg: T.greenSoft, fg: T.green },
    cashback: { label: "Hoàn tiền", csv: "Hoàn tiền", bg: T.sageSoft, fg: T.sage },
    adjustment: { label: "Điều chỉnh", csv: "Điều chỉnh", bg: T.oliveSoft, fg: T.olive },
  };
  // r làm TĂNG dư nợ (quẹt thẻ, điều chỉnh dương) hay GIẢM dư nợ (thanh toán, hoàn tiền...).
  // Dấu HIỂN THỊ tính theo HẠN MỨC khả dụng: tăng dư nợ = trừ hạn mức → "−"; giảm dư nợ = trả lại
  // hạn mức → "+". (Màu giữ nguyên: đỏ = tăng dư nợ, xanh = giảm dư nợ.)
  const isIncrease = (r) => r.kind === "charge" || r.kind === "charge_paid" || r.kind === "charge_partial" || (r.kind === "adjustment" && r.amount >= 0);

  // Xuất ĐÚNG danh sách đang hiển thị (đã áp dụng tháng + khoảng ngày + tìm kiếm) ra CSV.
  const exportHistoryCsv = () => {
    if (filteredHistory.length === 0) return;
    const header = ["Ngày", "Loại", "Nội dung", "Số tiền (đ)"];
    const rows = filteredHistory.map((r) => [
      r.date,
      KIND_META[r.kind].csv,
      `${r.label || ""}${r.sub ? ` · ${r.sub}` : ""}`,
      isIncrease(r) ? -Math.abs(r.amount) : Math.abs(r.amount),
    ]);
    downloadCsv(`lich-su-the-tin-dung_${month}.csv`, header, rows);
  };

  const deletingEntry = confirmDeleteLedgerId ? (creditLedger || []).find((e) => e.id === confirmDeleteLedgerId) : null;
  const deletingPaidCount = deletingEntry && deletingEntry.type === "payment" ? parseCreditPaymentNote(deletingEntry.note).txIds.length : 0;

  return (
    <div className="space-y-4">
      {/* 4 KPI: Dư nợ cuối kỳ / Phát sinh kỳ này / Hạn mức còn lại / Khả năng thanh toán */}
      <div className={`grid gap-3 items-stretch ${mobile ? "grid-cols-1" : "grid-cols-2 xl:grid-cols-4 auto-rows-fr"}`}>
        <KpiCard
          icon={CreditCard}
          label={lastClosed.overdue ? "Dư nợ cuối kỳ (QUÁ HẠN)" : "Dư nợ cuối kỳ"}
          value={mfmt(lastClosed.amount, hideAmounts)}
          accent={lastClosed.overdue ? T.rust : T.olive}
          breakdown={closedBreakdown}
        />
        <KpiCard
          icon={TrendingUp}
          label="Phát sinh kỳ này (chưa chốt)"
          value={mfmt(current.spendThisCycle, hideAmounts)}
          accent={T.sage}
          breakdown={[
            { label: "Chốt sao kê:", value: `${formatDateVN(current.closingDate)} (${closeDays <= 0 ? "hôm nay" : `còn ${closeDays} ngày`})`, stacked: true },
          ]}
        />
        <KpiCard
          icon={CreditCard}
          label="Hạn mức còn lại"
          value={current.limit != null ? mfmt(current.available, hideAmounts) : "Không giới hạn"}
          accent={current.limit != null && current.available < 0 ? T.rust : T.sage}
          // Luôn hiện 2 dòng giải thích (chưa có hoàn tiền thì hiện 0 đ) để thấy rõ chỗ hoàn tiền sẽ đi vào.
          breakdown={[
            { label: "Hoàn tiền chờ trừ nợ", value: current.pendingCredit > 0 ? `+${mfmt(current.pendingCredit, hideAmounts)}` : mfmt(0, hideAmounts) },
            { label: "Trừ khi chốt kỳ", value: formatDateVN(current.closingDate) },
          ]}
        />
        <KpiCard
          icon={Landmark}
          label="Khả năng thanh toán"
          value={payRatio == null ? "—" : payRatio.toFixed(2)}
          accent={payRatio == null ? T.sage : ratioOk ? T.green : T.rust}
          breakdown={[
            { label: "Tiền trong tài khoản", value: mfmt(bankBalance, hideAmounts) },
            { label: "Dư nợ cuối kỳ", value: mfmt(closedForRatio, hideAmounts) },
          ]}
        />
      </div>

      {/* 2 cột: TRÁI = Cài đặt thẻ (trên) + Chức năng thẻ (dưới) | PHẢI = Lịch sử thẻ tín dụng.
          Trên desktop, cột phải được "ghim" bằng đúng chiều cao cột trái (inner absolute) và danh
          sách bên trong tự cuộn — giống Nhật ký ở tab Ghi chép thu chi; trên mobile xếp chồng và
          danh sách có chiều cao tối đa cố định rồi cuộn. */}
      <div className={`grid gap-4 ${mobile ? "grid-cols-1" : "grid-cols-10 items-stretch"}`}>
        <div className={`space-y-4 min-w-0 ${mobile ? "" : "col-span-4"}`}>
          {/* Cài đặt thẻ */}
          <div className="rounded-2xl bg-white p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <CreditCard size={15} style={{ color: T.sage }} />
                <h3 className="text-sm font-medium" style={{ color: T.ink }}>Cài đặt thẻ</h3>
              </div>
              <button onClick={() => (editingSettings ? setEditingSettings(false) : startEditSettings())} className="p-1.5 rounded-md" style={{ color: T.muted }} title="Sửa hạn mức / ngày chốt / số ngày ân hạn">
                <Pencil size={13} />
              </button>
            </div>
            {editingSettings ? (
              <div className="space-y-3">
                <div className="grid gap-3 grid-cols-1">
                  <div>
                    <label className="text-xs mb-1 block" style={{ color: T.muted }}>Hạn mức (để trống = không giới hạn)</label>
                    <input type="text" inputMode="numeric" value={formatAmount(draft.limit)}
                      onChange={(e) => setDraft((d) => ({ ...d, limit: digitsOnly(e.target.value) }))}
                      placeholder="VD: 20.000.000" className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                  </div>
                  <div>
                    <label className="text-xs mb-1 block" style={{ color: T.muted }}>Ngày chốt sao kê (1-31)</label>
                    <input type="number" inputMode="numeric" min={1} max={31} value={draft.closingDay}
                      onChange={(e) => setDraft((d) => ({ ...d, closingDay: e.target.value }))}
                      className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                  </div>
                  <div>
                    <label className="text-xs mb-1 block" style={{ color: T.muted }}>Số ngày ân hạn</label>
                    <input type="number" inputMode="numeric" min={0} value={draft.graceDays}
                      onChange={(e) => setDraft((d) => ({ ...d, graceDays: e.target.value }))}
                      className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                  </div>
                </div>
                <div className="flex gap-2">
                  <button onClick={saveSettings} className="rounded-lg text-white text-sm font-medium py-2 px-4 flex items-center gap-1.5" style={{ background: T.inkSolid }}>
                    <Check size={14} /> Lưu
                  </button>
                  <button onClick={() => setEditingSettings(false)} className="rounded-lg border px-3 text-sm" style={{ borderColor: T.border, color: T.muted }}>Hủy</button>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 grid-cols-1">
                <div>
                  <p className="text-[11px] mb-1" style={{ color: T.muted }}>Hạn mức</p>
                  <p className="text-sm font-medium ff-mono" style={{ color: T.ink }}>{creditCardSettings.limit != null ? mfmt(creditCardSettings.limit, hideAmounts) : "Không giới hạn"}</p>
                </div>
                <div>
                  <p className="text-[11px] mb-1" style={{ color: T.muted }}>Chốt sao kê</p>
                  <p className="text-sm font-medium" style={{ color: T.ink }}>Ngày {creditCardSettings.closingDay} hàng tháng ({closeDays <= 0 ? "hôm nay" : `còn ${closeDays} ngày`})</p>
                </div>
                <div>
                  <p className="text-[11px] mb-1" style={{ color: T.muted }}>Ân hạn</p>
                  <p className="text-sm font-medium" style={{ color: T.ink }}>{creditCardSettings.graceDays} ngày sau chốt sao kê</p>
                </div>
              </div>
            )}
          </div>

          {/* Chức năng thẻ: Thanh toán (từng giao dịch) / Hoàn tiền — luôn bằng chuyển khoản.
              Giao diện GIỮ NGUYÊN ở cả 2 chế độ (không ẩn/hiện ô nào cho khỏi giật layout): sang
              chế độ Hoàn tiền thì ô "Thanh toán cho giao dịch nào" chỉ bị KHOÁ (disabled). */}
          <div ref={fnPanelRef} className="rounded-2xl bg-white p-4">
            <h3 className="text-sm font-medium mb-3" style={{ color: T.ink }}>
              Chức năng thẻ
              {editing && <span className="text-xs font-normal ml-2" style={{ color: T.sage }}>· Đang sửa bản ghi</span>}
            </h3>
            <div className="flex rounded-lg overflow-hidden text-xs mb-3" style={{ border: `1px solid ${T.border}` }}>
              {[
                { key: "pay", label: "Thanh toán" },
                { key: "refund", label: "Hoàn tiền" },
              ].map((opt) => (
                <button type="button" key={opt.key} onClick={() => setFnTab(opt.key)}
                  disabled={!!editing && opt.key !== fnTab}
                  className="flex-1 py-2 font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                  style={fnTab === opt.key ? { background: T.inkSolid, color: "#fff" } : { background: T.card, color: T.muted }}>
                  {opt.label}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (isPayMode) { if (canPay) setConfirmPayOpen(true); } else submitRefund(e);
              }}
              className="space-y-2.5"
            >
              {/* Thanh thông tin: thanh toán trừ từ tài khoản ngân hàng; hoàn tiền cộng vào thẻ (giảm dư nợ) */}
              {isPayMode ? (
                <div className="flex items-center justify-between gap-2 text-xs rounded-lg px-3 py-2" style={{ background: T.greenSoft, color: T.green }}>
                  <span className="flex items-center gap-1.5"><Landmark size={12} /> Trả bằng chuyển khoản</span>
                  <span className="ff-mono font-semibold">{mfmt(plan.bankAvailable, hideAmounts)}</span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-xs rounded-lg px-3 py-2" style={{ background: T.sageSoft, color: T.sage }}>
                  <span className="flex items-center gap-1.5"><CreditCard size={12} /> Hoàn vào thẻ tín dụng</span>
                  <span className="ff-mono font-semibold">Dư nợ {mfmt(debtTotal, hideAmounts)}</span>
                </div>
              )}

              <div>
                <label className="text-xs mb-1 block" style={{ color: T.muted }}>Thanh toán cho giao dịch nào</label>
                <button
                  type="button"
                  onClick={() => isPayMode && payableTx.length > 0 && setDropdownOpen((o) => !o)}
                  disabled={!isPayMode || payableTx.length === 0}
                  className="w-full flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm text-left disabled:cursor-not-allowed disabled:opacity-60"
                  style={fieldStyle}
                >
                  <span className="truncate">
                    {!isPayMode
                      ? "Không áp dụng khi hoàn tiền"
                      : payableTx.length === 0
                        ? "Chưa có giao dịch cần thanh toán"
                        : selectedPayable.length === 0
                          ? `Chọn giao dịch (${payableTx.length} chưa thanh toán)`
                          : `Đã chọn ${selectedPayable.length}/${payableTx.length} giao dịch`}
                  </span>
                  <ChevronDown size={14} style={{ color: T.muted, transform: isPayMode && dropdownOpen ? "rotate(180deg)" : undefined }} />
                </button>
                {isPayMode && dropdownOpen && payableTx.length > 0 && (
                  <div className="mt-1 rounded-lg border overflow-hidden" style={{ borderColor: T.border, background: T.card }}>
                    <label className="flex items-center gap-2.5 px-3 py-2 text-xs font-semibold cursor-pointer" style={{ color: T.ink, borderBottom: `1px solid ${T.border}` }}>
                      <input type="checkbox" checked={allSelected} onChange={toggleAll} style={{ accentColor: T.inkSolid }} />
                      Chọn tất cả ({payableTx.length})
                    </label>
                    <div className="max-h-56 overflow-y-auto">
                      {/* Mỗi dòng: tick chọn (mặc định điền full "remaining" = phần còn nợ của giao dịch
                          đó) + khi đã chọn, Ô NHẬP SỐ TIỀN thay cho số tĩnh — sửa xuống thấp hơn remaining
                          để TRẢ MỘT PHẦN (phần còn lại vẫn là nợ thẻ, chờ đợt sau). "Còn nợ X/Y" chỉ hiện
                          khi giao dịch này ĐÃ được trả một phần từ trước (remaining < amount gốc). */}
                      {payableTx.map((t, idx) => {
                        const key = String(t.id);
                        const isSelected = key in selectedAmounts;
                        const paidBefore = t.remaining < t.amount;
                        return (
                          <label key={t.id} className="flex items-center gap-2.5 px-3 py-2 cursor-pointer"
                            style={idx !== payableTx.length - 1 ? { borderBottom: `1px solid ${T.border}` } : undefined}>
                            <input type="checkbox" checked={isSelected} onChange={() => toggleSelected(t)} style={{ accentColor: T.inkSolid }} />
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm truncate" style={{ color: T.ink }}>{t.category}{t.subcategory ? ` · ${t.subcategory}` : ""}</span>
                              <span className="block text-[11px]" style={{ color: T.muted }}>
                                {formatDateVN(t.date)}{paidBefore ? ` · Còn nợ ${mfmt(t.remaining, hideAmounts)}/${mfmt(t.amount, hideAmounts)}` : ""}
                              </span>
                            </span>
                            {isSelected ? (
                              <span className="shrink-0" onClick={(e) => e.stopPropagation()}>
                                <input
                                  type="text" inputMode="numeric"
                                  value={formatAmount(selectedAmounts[key])}
                                  onChange={(e) => setAmountFor(t.id, digitsOnly(e.target.value))}
                                  className="w-28 rounded-md border px-2 py-1 text-sm text-right ff-mono focus:outline-none"
                                  style={fieldStyle}
                                />
                              </span>
                            ) : (
                              <span className="text-sm font-semibold ff-mono shrink-0" style={{ color: T.rust }}>{mfmt(t.remaining, hideAmounts)}</span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="text-xs mb-1 block" style={{ color: T.muted }}>{isPayMode ? "Ngày thanh toán" : "Ngày hoàn tiền"}</label>
                {isPayMode ? (
                  <DateInputVN value={payDate} onChange={(e) => setPayDate(e.target.value)} min={editingPayEntry ? undefined : lastClosed.end} max={todayISO()}
                    wrapperClassName="w-full" fieldClassName="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                ) : (
                  <DateInputVN value={refundDate} onChange={(e) => setRefundDate(e.target.value)} max={todayISO()}
                    wrapperClassName="w-full" fieldClassName="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                )}
                {isPayMode && !payDateValid && (
                  <p className="text-[11px] mt-1" style={{ color: T.rust }}>
                    {editingPayEntry ? "Ngày thanh toán không được ở tương lai." : `Ngày thanh toán phải từ ngày chốt sao kê (${formatDateVN(lastClosed.end)}) đến hôm nay.`}
                  </p>
                )}
              </div>

              {/* Ô số tiền: thanh toán = tổng tự cộng từ các giao dịch đã chọn (chỉ đọc);
                  hoàn tiền = ô nhập số tiền — cùng vị trí, cùng kích thước. */}
              {isPayMode ? (
                <div>
                  <div className="flex items-center justify-between text-sm rounded-lg px-3 py-2" style={{ background: T.card, border: `1px solid ${T.border}` }}>
                    <span style={{ color: T.muted }}>Tổng thanh toán{selectedPayable.length > 0 ? ` (${selectedPayable.length} giao dịch)` : ""}</span>
                    <span className="font-semibold ff-mono" style={{ color: T.ink }}>{mfmt(payTransfer, hideAmounts)}</span>
                  </div>
                  {refundUsed > 0 && (
                    <p className="text-[11px] mt-1" style={{ color: T.green }}>
                      Đã tự trừ hoàn tiền {mfmt(refundUsed, hideAmounts)} (tổng các giao dịch {mfmt(payTotal, hideAmounts)}).
                    </p>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <input type="text" inputMode="numeric" value={formatAmount(refundAmount)}
                    onChange={(e) => setRefundAmount(digitsOnly(e.target.value))}
                    placeholder="Số tiền hoàn" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none" style={fieldStyle} />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
                </div>
              )}

              <div>
                <label className="text-xs mb-1 block" style={{ color: T.muted }}>Ghi chú (tuỳ chọn)</label>
                {isPayMode ? (
                  <input type="text" value={payNote} onChange={(e) => setPayNote(e.target.value)}
                    placeholder="VD: Trả qua app ngân hàng..." className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                ) : (
                  <input type="text" value={refundNote} onChange={(e) => setRefundNote(e.target.value)}
                    placeholder="VD: Hoàn tiền mua sắm Shopee..." className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={fieldStyle} />
                )}
              </div>

              {isPayMode && insufficientForPay && (
                <p className="text-[11px]" style={{ color: T.rust }}>
                  Tài khoản ngân hàng không đủ số dư — hiện chỉ còn {mfmt(plan.bankAvailable, hideAmounts)}, cần {mfmt(payTransfer, hideAmounts)}.
                </p>
              )}

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={isPayMode ? !canPay : !canRefund}
                  className="flex-1 rounded-lg text-white text-sm font-medium py-2 flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: T.inkSolid }}
                >
                  <Check size={13} />{" "}
                  {editing ? (isPayMode ? "Cập nhật thanh toán" : "Cập nhật hoàn tiền") : isPayMode ? "Thanh toán" : "Ghi nhận hoàn tiền"}
                </button>
                {editing && (
                  <button type="button" onClick={cancelEdit} className="rounded-lg border px-3 text-sm" style={{ borderColor: T.border, color: T.muted }}>
                    Hủy
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {/* Lịch sử thẻ tín dụng */}
        <div className={mobile ? "min-w-0" : "relative min-w-0 min-h-[520px] col-span-6"}>
          <div className={`rounded-2xl bg-white overflow-hidden ${mobile ? "" : "absolute inset-0 flex flex-col"}`}>
            <div className="p-4 shrink-0" style={{ borderBottom: `1px solid ${T.border}` }}>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-sm font-medium" style={{ color: T.ink }}>Lịch sử thẻ tín dụng · {monthLabel(month)}</h3>
                {/* Nút xuất CSV chỉ hiện ở bản Web (giống Nhật ký ở tab Ghi chép thu chi). */}
                {!mobile && (
                  <button
                    type="button"
                    onClick={exportHistoryCsv}
                    disabled={filteredHistory.length === 0}
                    title="Xuất file CSV (mở bằng Excel/Google Sheets) để tự phân tích, theo dõi"
                    className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                    style={{ borderColor: T.border, color: T.ink, background: T.card }}
                  >
                    <Download size={13} /> Xuất CSV
                  </button>
                )}
              </div>
              <div className="relative mb-2.5">
                <Search size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input
                  type="text"
                  value={histSearch}
                  onChange={(e) => setHistSearch(e.target.value)}
                  placeholder="Tìm theo nội dung hoặc số tiền..."
                  className="w-full rounded-lg border pl-8 pr-8 py-2 text-sm focus:outline-none"
                  style={fieldStyle}
                />
                {histSearch && (
                  <button type="button" onClick={() => setHistSearch("")} aria-label="Xoá tìm kiếm" className="absolute"
                    style={{ right: 8, top: "50%", transform: "translateY(-50%)", color: T.muted }}>
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className={`flex gap-2 ${mobile ? "flex-col" : "items-center justify-between flex-nowrap"}`}>
              <div className={`inline-flex rounded-full p-0.5 gap-0.5 ${mobile ? "w-full" : "shrink-0"}`} style={{ background: T.border }}>
                {[
                  { key: "all", label: "Tất cả" },
                  { key: "charge", label: "Quẹt thẻ" },
                  { key: "payment", label: "Thanh toán" },
                  { key: "cashback", label: "Hoàn tiền" },
                ].map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setHistType(opt.key)}
                    className={`font-semibold py-1.5 rounded-full whitespace-nowrap ${mobile ? "text-xs px-2.5 flex-1" : "text-[11.5px] px-2"}`}
                    style={{
                      border: "none", cursor: "pointer",
                      background: histType === opt.key ? T.inkSolid : "transparent",
                      color: histType === opt.key ? "#fff" : T.muted,
                    }}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className={`flex items-center text-xs ${mobile ? "w-full gap-1.5" : "shrink-0 gap-1.5 text-[11.5px]"}`} style={{ color: T.muted }}>
                <span className="shrink-0">Từ</span>
                <DateInputVN
                  value={histFrom}
                  min={`${month}-01`}
                  max={histTo || histMaxDate}
                  onChange={(e) => setHistFrom(e.target.value > histMaxDate ? histMaxDate : e.target.value)}
                  wrapperClassName={mobile ? "flex-1 min-w-0 grid-cols-[minmax(0,1fr)]" : "w-[120px] shrink-0 grid-cols-[minmax(0,1fr)]"}
                  fieldClassName={`w-full rounded-lg border py-1 focus:outline-none ${mobile ? "px-2 text-xs" : "px-1.5 text-[11.5px]"}`}
                  style={fieldStyle}
                />
                <span className="shrink-0">đến</span>
                <DateInputVN
                  value={histTo}
                  min={histFrom || `${month}-01`}
                  max={histMaxDate}
                  onChange={(e) => setHistTo(e.target.value > histMaxDate ? histMaxDate : e.target.value)}
                  wrapperClassName={mobile ? "flex-1 min-w-0 grid-cols-[minmax(0,1fr)]" : "w-[120px] shrink-0 grid-cols-[minmax(0,1fr)]"}
                  fieldClassName={`w-full rounded-lg border py-1 focus:outline-none ${mobile ? "px-2 text-xs" : "px-1.5 text-[11.5px]"}`}
                  style={fieldStyle}
                />
              </div>
              </div>
            </div>

            <div
              className={mobile ? "" : "flex-1 min-h-0"}
              style={mobile ? { maxHeight: MOBILE_JOURNAL_MAX_HEIGHT, overflowY: "auto" } : { overflowY: "auto" }}
            >
              {filteredHistory.length === 0 ? (
                <p className="text-sm text-center py-10" style={{ color: T.muted }}>
                  {histSearchTrimmed ? "Không tìm thấy giao dịch nào phù hợp." : "Chưa có giao dịch thẻ nào trong khoảng thời gian này."}
                </p>
              ) : (
                filteredHistory.map((r, idx) => {
                  const meta = KIND_META[r.kind];
                  const increase = isIncrease(r);
                  const settled = r.kind === "charge_paid";
                  const amountColor = settled ? T.muted : increase ? T.rust : T.green;
                  const barColor = settled ? T.green : increase ? T.rust : T.green;
                  const canDelete = r.kind === "payment" || r.kind === "cashback" || r.kind === "adjustment";
                  return (
                    <div key={r.id} className="flex items-center gap-3 px-4 py-3"
                      style={{
                        ...(idx !== filteredHistory.length - 1 ? { borderBottom: `1px solid ${T.border}` } : {}),
                        ...(editing && editing.id === r.sourceId && r.editable ? { background: T.card } : {}),
                      }}>
                      <span className="w-1.5 h-8 rounded-full shrink-0" style={{ background: barColor }} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium truncate" title={r.label} style={{ color: T.ink }}>
                          {r.label || "—"}{r.sub ? ` · ${r.sub}` : ""}
                        </p>
                        <p className="text-xs" style={{ color: T.muted }}>
                          {formatDateVN(r.date)}
                          {r.kind === "charge_partial" ? ` · đã trả ${mfmt(r.creditPaidAmount, hideAmounts)}/${mfmt(r.amount, hideAmounts)}` : ""}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold px-2 py-1 rounded-full text-[10.5px]" style={{ background: meta.bg, color: meta.fg }}>
                        {meta.label}
                      </span>
                      <p className="text-sm font-semibold shrink-0 ff-mono" style={{ color: amountColor }}>
                        {increase ? "−" : "+"}{mfmt(Math.abs(r.amount), hideAmounts)}
                      </p>
                      <div className="w-[60px] shrink-0 flex items-center justify-end gap-0.5">
                        {r.editable && (
                          <button onClick={() => startEditEntry(r.sourceId)} title="Sửa bản ghi này" className="p-1.5 rounded-md" style={{ color: T.muted }}>
                            <Pencil size={14} />
                          </button>
                        )}
                        {canDelete && (
                          <button onClick={() => setConfirmDeleteLedgerId(r.sourceId)} title="Xoá bản ghi này" className="p-1.5 rounded-md" style={{ color: T.muted }}>
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        open={!!confirmDeleteLedgerId}
        title="Xoá bản ghi"
        message={
          deletingPaidCount > 0
            ? `Xoá bản ghi thanh toán này? Phần tiền bản ghi này đã trả cho ${deletingPaidCount} giao dịch sẽ được hoàn lại đúng số đó (giao dịch trở về chưa thanh toán, hoặc giảm bớt phần đã trả nếu còn được trả một phần từ bản ghi khác) và số tiền sẽ không còn bị trừ khỏi tài khoản.`
            : deletingEntry && deletingEntry.type === "cashback"
              ? "Xoá bản ghi hoàn tiền này? Hạn mức khả dụng sẽ giảm tương ứng. Nếu khoản hoàn tiền đã được trừ vào một lần thanh toán thì hãy sửa hoặc xoá lần thanh toán đó trước."
              : "Xoá bản ghi này khỏi sổ cái thẻ tín dụng? Hành động này không ảnh hưởng tới giao dịch quẹt thẻ gốc."
        }
        onConfirm={async () => {
          const id = confirmDeleteLedgerId;
          await onDeleteCreditLedgerEntry(id);
          if (editing && editing.id === id) cancelEdit();
          setConfirmDeleteLedgerId(null);
        }}
        onCancel={() => setConfirmDeleteLedgerId(null)}
      />

      <PayConfirmModal
        open={confirmPayOpen}
        title={editingPayEntry ? "Cập nhật thanh toán" : "Thanh toán thẻ tín dụng"}
        items={selectedPayable}
        payDate={payDate}
        payTotal={payTotal}
        refundUsed={refundUsed}
        payTransfer={payTransfer}
        confirmLabel={paying ? "Đang xử lý..." : editingPayEntry ? "Cập nhật" : "Thanh toán"}
        paying={paying}
        insufficientMsg={insufficientForPay ? `Tài khoản ngân hàng không đủ số dư — hiện chỉ còn ${mfmt(plan.bankAvailable, hideAmounts)}, cần ${mfmt(payTransfer, hideAmounts)}.` : null}
        onConfirm={confirmPay}
        onCancel={() => !paying && setConfirmPayOpen(false)}
        hideAmounts={hideAmounts}
      />
    </div>
  );
}

// ---------- Tab 2: Cash flow tree ----------
function TreeStyles() {
  return (
    <style>{`
      .fin-tree, .fin-tree ul { display:flex; justify-content:center; }
      .fin-tree ul { padding-top:24px; position:relative; }
      .fin-tree li { list-style:none; position:relative; padding:24px 10px 0 10px; display:flex; flex-direction:column; align-items:center; }
      .fin-tree li::before, .fin-tree li::after { content:''; position:absolute; top:0; right:50%; width:50%; height:24px; border-top:2px solid ${T.border}; }
      .fin-tree li::after { right:auto; left:50%; border-left:2px solid ${T.border}; }
      .fin-tree li:only-child::before, .fin-tree li:only-child::after { display:none; }
      .fin-tree li:only-child { padding-top:0; }
      .fin-tree li:first-child::before, .fin-tree li:last-child::after { border:0 none; }
      .fin-tree ul ul::before { content:''; position:absolute; top:0; left:50%; width:0; height:24px; border-left:2px solid ${T.border}; }
    `}</style>
  );
}

function NodeBox({ children, className = "", style }) {
  return <div className={`rounded-xl px-3 py-2 text-left min-w-[140px] ${className}`} style={style}>{children}</div>;
}

function CashFlowTab({ transactions, month, budgets, viewMode = "web", hideAmounts, cumulativeUnallocated, carryOverBalance = 0 }) {
  // txMonth KHÔNG loại thẻ tín dụng nữa — dùng budgetAmountOf(t) để lấy đúng phần đã tính là chi
  // thật (xem comment ở computeCumulativeUnallocated): trả một phần thì tính ngay phần đó.
  const txMonth = useMemo(
    () => transactions.filter((t) => t.date.startsWith(month)),
    [transactions, month]
  );
  const totalIncome = txMonth.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = txMonth.filter((t) => t.type === "expense").reduce((s, t) => s + budgetAmountOf(t), 0);
  // Tổng "nguồn tiền vào" hiển thị ở gốc cây = thu nhập thật của tháng này CỘNG số dư mang
  // sang từ cuối tháng trước (carry-over) — chỉ là con số hiển thị, KHÔNG cộng vào số dư ví thật.
  const totalIncomeWithCarryOver = totalIncome + carryOverBalance;
  const mb = budgets[month] || { total: null, categories: {} };

  const incomeByCat = useMemo(() => {
    const map = {};
    txMonth.filter((t) => t.type === "income").forEach((t) => { map[t.category] = (map[t.category] || 0) + t.amount; });
    const list = Object.entries(map).map(([name, value]) => ({ name, value }));
    // Nhánh ẢO đại diện cho số dư còn lại từ tháng trước — đây CHỈ LÀ CƠ CHẾ HIỂN THỊ để tổng
    // "dòng tiền vào" của tháng phản ánh đúng số tiền thực sự đang sẵn có, KHÔNG phải một
    // giao dịch thật và không được ghi vào fin_transactions / không cộng vào walletBalances.
    if (carryOverBalance !== 0) {
      list.unshift({
        name: carryOverBalance >= 0 ? "Số dư tháng trước" : "Nợ tháng trước",
        value: carryOverBalance,
        isCarryOver: true,
      });
    }
    return list;
  }, [txMonth, carryOverBalance]);

  // TRƯỚC (cũ): "Chưa phân bổ" = thu nhập tháng này − tổng ngân sách đã lập cho tháng này.
  // SAU (mới): dùng "Chưa phân bổ" LŨY KẾ (kiểu YNAB) do App tính sẵn — khớp với OverviewTab
  // và BudgetTab, xem computeCumulativeUnallocated ở đầu file.
  const unallocated = cumulativeUnallocated;

  const expenseByCat = useMemo(() => {
    const map = {};
    // Khởi tạo từ TẤT CẢ danh mục đã lập ngân sách cho tháng này (kể cả khi chưa chi đồng nào) —
    // để "Dòng tiền ra" luôn phản ánh đầy đủ kế hoạch ngân sách, không chỉ những gì đã thực chi.
    // Danh mục chưa chi gì sẽ hiện với "còn lại" = đúng bằng hạn mức đã đặt.
    Object.keys(mb.categories).forEach((name) => {
      map[name] = { name, value: 0, items: [] };
    });
    // Chỉ đưa vào cây những khoản ĐÃ TÍNH là chi thật (budgetAmountOf > 0) — quẹt thẻ chưa trả
    // đồng nào thì chưa xuất hiện; trả một phần thì hiện với ĐÚNG số tiền đã trả (không phải
    // toàn bộ giá trị giao dịch gốc), phần còn thiếu vẫn là nợ thẻ, không nằm trong "dòng tiền ra".
    txMonth.filter((t) => t.type === "expense" && budgetAmountOf(t) > 0).forEach((t) => {
      const amt = budgetAmountOf(t);
      if (!map[t.category]) map[t.category] = { name: t.category, value: 0, items: [] };
      map[t.category].value += amt;
      map[t.category].items.push(amt === t.amount ? t : { ...t, amount: amt });
    });
    Object.values(map).forEach((c) => {
      c.items.sort((a, b) => a.date.localeCompare(b.date));
      // Gộp các khoản chi trong cùng danh mục theo NGÀY — bấm vào danh mục sẽ ra danh sách
      // ngày (gọn hơn nhiều so với liệt kê từng khoản lẻ), bấm tiếp vào 1 ngày mới xem chi
      // tiết các khoản trong đúng ngày đó.
      const byDayMap = {};
      c.items.forEach((it) => {
        if (!byDayMap[it.date]) byDayMap[it.date] = { date: it.date, items: [], total: 0 };
        byDayMap[it.date].items.push(it);
        byDayMap[it.date].total += it.amount;
      });
      c.itemsByDay = Object.values(byDayMap).sort((a, b) => a.date.localeCompare(b.date));
    });
    // Sắp xếp theo hạn mức ngân sách giảm dần trước (ổn định kể cả với danh mục chưa phát sinh chi
    // tiêu nào), rồi mới tới số đã chi cho các danh mục không có ngân sách (phát sinh ngoài kế hoạch).
    const list = Object.values(map).sort((a, b) => {
      const budgetA = mb.categories[a.name];
      const budgetB = mb.categories[b.name];
      if (budgetA != null && budgetB != null) return budgetB - budgetA;
      if (budgetA != null) return -1;
      if (budgetB != null) return 1;
      return b.value - a.value;
    });
    // Dòng tiền ra luôn phải bằng dòng tiền vào: phần thu nhập chưa chi tiêu (hoặc chi vượt thu nhập)
    // luôn xuất hiện như một danh mục lv1, và tự động co lại khi bạn ghi thêm chi tiêu.
    list.push({ name: "Chưa phân bổ", value: unallocated, items: [], itemsByDay: [], isUnallocated: true });
    return list;
  }, [txMonth, unallocated, mb]);

  const [expanded, setExpanded] = useState(() => new Set());
  const toggle = (name) => setExpanded((prev) => { const next = new Set(prev); next.has(name) ? next.delete(name) : next.add(name); return next; });
  // Cấp 2: ngày nào đang được mở rộng bên trong 1 danh mục — key dạng "TênDanhMục::YYYY-MM-DD"
  // để cùng 1 ngày ở 2 danh mục khác nhau không bị đụng trạng thái mở/đóng của nhau.
  const [expandedDays, setExpandedDays] = useState(() => new Set());
  const toggleDay = (key) => setExpandedDays((prev) => { const next = new Set(prev); next.has(key) ? next.delete(key) : next.add(key); return next; });
  useEffect(() => { setExpanded(new Set()); setExpandedDays(new Set()); }, [month]);

  if (viewMode === "app") {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl bg-white p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Dòng tiền vào</h3>
            <span className="text-sm font-semibold" style={{ color: T.green }}>{mfmt(totalIncomeWithCarryOver, hideAmounts)}</span>
          </div>
          {totalIncomeWithCarryOver === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: T.muted }}>Chưa ghi nhận thu nhập nào trong tháng này.</p>
          ) : (
            <div className="space-y-2">
              {incomeByCat.map((c) => (
                <div
                  key={c.name}
                  className="flex items-center justify-between rounded-xl px-3 py-2.5"
                  style={c.isCarryOver ? { border: `1.5px dashed ${T.olive}`, background: T.oliveSoft } : { background: T.greenSoft }}
                >
                  <span className="text-sm" style={{ color: c.isCarryOver ? T.olive : T.green }}>{c.name}</span>
                  <span className="text-sm font-semibold" style={{ color: T.ink }}>{mfmt(c.isCarryOver ? Math.abs(c.value) : c.value, hideAmounts)}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white p-4">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Dòng tiền ra</h3>
            <span className="text-sm font-semibold" style={{ color: T.rust }}>{mfmt(totalExpense, hideAmounts)}</span>
          </div>
          {totalIncomeWithCarryOver === 0 && totalExpense === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: T.muted }}>Chưa ghi nhận dòng tiền nào trong tháng này.</p>
          ) : (
            <div className="space-y-2.5">
              {expenseByCat.map((c) => {
                if (c.isUnallocated) {
                  const isNegative = c.value < 0;
                  const uColor = isNegative ? T.rust : "#B8B29A";
                  return (
                    <div key={c.name} className="flex items-center justify-between rounded-xl px-3 py-2.5" style={{ border: `1px solid ${T.border}`, borderLeft: `4px solid ${uColor}` }}>
                      <span className="text-sm" style={{ color: T.muted }}>{isNegative ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}</span>
                      <span className="text-sm font-semibold" style={{ color: isNegative ? T.rust : T.ink }}>{mfmt(Math.abs(c.value), hideAmounts)}</span>
                    </div>
                  );
                }
                const isOpen = expanded.has(c.name);
                const color = colorFor(c.name);
                const catBudget = mb.categories[c.name];
                const remaining = catBudget != null ? catBudget - c.value : null;
                return (
                  <div key={c.name} className="rounded-xl overflow-hidden" style={{ border: `1px solid ${T.border}`, borderLeft: `4px solid ${color}` }}>
                    <button onClick={() => toggle(c.name)} className="w-full flex items-center justify-between px-3 py-2.5 text-left">
                      <div className="flex items-center gap-1.5 min-w-0">
                        {isOpen ? <ChevronDown size={13} style={{ color: T.muted }} /> : <ChevronRight size={13} style={{ color: T.muted }} />}
                        <span className="text-sm truncate" style={{ color: T.ink }}>{c.name}</span>
                      </div>
                      <div className="text-right shrink-0">
                        {catBudget != null && <p className="text-[11px]" style={{ color: T.muted }}>hạn mức {mfmt(catBudget, hideAmounts)}</p>}
                        <p className="text-sm font-semibold" style={{ color: remaining != null && remaining < 0 ? T.rust : T.ink }}>
                          {mfmt(remaining != null ? remaining : c.value, hideAmounts)}
                        </p>
                      </div>
                    </button>
                    {isOpen && (
                      <div className="px-3 pb-2.5 space-y-1.5" style={{ borderTop: `1px solid ${T.border}` }}>
                        {c.itemsByDay.length === 0 ? (
                          <p className="text-xs pt-1.5" style={{ color: T.muted }}>Chưa có khoản chi nào trong danh mục này.</p>
                        ) : (
                          c.itemsByDay.map((day) => {
                            const dayKey = `${c.name}::${day.date}`;
                            const dayOpen = expandedDays.has(dayKey);
                            return (
                              <div key={day.date} className="pt-1.5">
                                <button type="button" onClick={() => toggleDay(dayKey)} className="w-full flex items-center justify-between text-xs">
                                  <span className="flex items-center gap-1" style={{ color: T.muted }}>
                                    {dayOpen ? <ChevronDown size={11} /> : <ChevronRight size={11} />}
                                    Ngày {day.date.slice(8, 10)} · {day.items.length} khoản
                                  </span>
                                  <span className="font-medium" style={{ color: T.ink }}>{mfmt(day.total, hideAmounts)}</span>
                                </button>
                                {dayOpen && (
                                  <div className="mt-1.5 pl-4 space-y-1.5" style={{ borderLeft: `2px solid ${T.border}` }}>
                                    {day.items.map((it) => (
                                      <div key={it.id} className="flex items-center justify-between text-xs pl-2">
                                        <span style={{ color: T.muted }}>{it.subcategory || "—"}</span>
                                        <span style={{ color: T.ink }}>{mfmt(it.amount, hideAmounts)}</span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <TreeStyles />

      <div className="rounded-2xl bg-white p-5 overflow-x-auto">
        <div className="mb-4">
          <h3 className="text-sm font-medium" style={{ color: T.ink }}>Dòng tiền vào — {monthLabel(month)}</h3>
        </div>
        {totalIncomeWithCarryOver === 0 ? (
          <p className="text-sm text-center py-8" style={{ color: T.muted }}>Chưa ghi nhận thu nhập nào trong tháng này.</p>
        ) : (
          <div className="fin-tree min-w-max mx-auto" style={{ transform: "scaleY(-1)" }}>
            <ul><li>
              <NodeBox className="min-w-[170px]" style={{ background: T.greenSolid, color: "#fff", transform: "scaleY(-1)" }}>
                <p className="text-xs opacity-90">Tổng thu nhập</p>
                <p className="font-semibold">{mfmt(totalIncomeWithCarryOver, hideAmounts)}</p>
              </NodeBox>
              <ul>
                {incomeByCat.map((c) => (
                  <li key={c.name}>
                    <NodeBox
                      style={
                        c.isCarryOver
                          ? { background: T.oliveSoft, border: `1.5px dashed ${T.olive}`, transform: "scaleY(-1)" }
                          : { background: T.greenSoft, transform: "scaleY(-1)" }
                      }
                    >
                      <p className="text-xs" style={{ color: c.isCarryOver ? T.olive : T.green }}>{c.name}</p>
                      <p className="text-sm font-semibold" style={{ color: T.ink }}>{mfmt(c.isCarryOver ? Math.abs(c.value) : c.value, hideAmounts)}</p>
                    </NodeBox>
                  </li>
                ))}
              </ul>
            </li></ul>
          </div>
        )}
      </div>

      <div className="rounded-2xl bg-white p-5 overflow-x-auto">
        <div className="mb-4">
          <h3 className="text-sm font-medium" style={{ color: T.ink }}>Dòng tiền ra — {monthLabel(month)}</h3>
        </div>
        {totalIncomeWithCarryOver === 0 && totalExpense === 0 ? (
          <p className="text-sm text-center py-8" style={{ color: T.muted }}>Chưa ghi nhận dòng tiền nào trong tháng này.</p>
        ) : (
          <div className="fin-tree min-w-max mx-auto">
            <ul><li>
              <NodeBox className="min-w-[170px]" style={{ background: T.rustSolid, color: "#fff" }}>
                <p className="text-xs opacity-90">Tổng dòng tiền ra</p>
                <p className="font-semibold">{mfmt(totalIncomeWithCarryOver, hideAmounts)}</p>
              </NodeBox>
              <ul>
                {expenseByCat.map((c) => {
                  if (c.isUnallocated) {
                    const isNegative = c.value < 0;
                    const uColor = isNegative ? T.rust : "#B8B29A";
                    return (
                      <li key={c.name}>
                        <NodeBox className="bg-white" style={{ border: `1px solid ${T.border}`, borderLeft: `4px solid ${uColor}` }}>
                          <p className="text-xs" style={{ color: T.muted }}>{isNegative ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}</p>
                          <p className="text-lg font-semibold mt-0.5" style={{ color: isNegative ? T.rust : T.ink }}>{mfmt(Math.abs(c.value), hideAmounts)}</p>
                        </NodeBox>
                      </li>
                    );
                  }
                  const isOpen = expanded.has(c.name);
                  const color = colorFor(c.name);
                  const catBudget = mb.categories[c.name];
                  const remaining = catBudget != null ? catBudget - c.value : null;
                  return (
                    <li key={c.name}>
                      <button onClick={() => toggle(c.name)} className="block">
                        <NodeBox className="bg-white transition-colors" style={{ border: `1px solid ${T.border}`, borderLeft: `4px solid ${color}` }}>
                          {catBudget != null && (
                            <p className="text-[11px] italic" style={{ color: T.muted }}>{mfmt(catBudget, hideAmounts)}</p>
                          )}
                          <div className="flex items-center gap-1 mt-0.5">
                            {isOpen ? <ChevronDown size={13} style={{ color: T.muted }} /> : <ChevronRight size={13} style={{ color: T.muted }} />}
                            <p className="text-xs" style={{ color: T.muted }}>{c.name}</p>
                          </div>
                          <p className="text-lg font-semibold mt-0.5" style={{ color: remaining != null ? (remaining < 0 ? T.rust : T.ink) : T.ink }}>
                            {mfmt(remaining != null ? remaining : c.value, hideAmounts)}
                          </p>
                        </NodeBox>
                      </button>

                      {isOpen && (
                        <div className="mt-3 pl-5 border-l-2 text-left" style={{ borderColor: T.border }}>
                          {c.itemsByDay.length === 0 ? (
                            <p className="text-xs" style={{ color: T.muted }}>Chưa có khoản chi nào trong danh mục này.</p>
                          ) : (
                            c.itemsByDay.map((day) => {
                              const dayKey = `${c.name}::${day.date}`;
                              const dayOpen = expandedDays.has(dayKey);
                              return (
                                <div key={day.date} className="relative pl-5 pt-2 first:pt-0">
                                  <span className="absolute left-[-1px] top-5 w-5 h-px" style={{ background: T.border }} />
                                  <button type="button" onClick={() => toggleDay(dayKey)} className="block">
                                    <NodeBox className="w-full max-w-xs bg-white transition-colors" style={{ border: `1px solid ${T.border}` }}>
                                      <div className="flex items-center gap-1">
                                        {dayOpen ? <ChevronDown size={12} style={{ color: T.muted }} /> : <ChevronRight size={12} style={{ color: T.muted }} />}
                                        <p className="text-[11px] font-medium" style={{ color: T.ink }}>Ngày {day.date.slice(8, 10)}</p>
                                        <span className="text-[10px] ml-auto" style={{ color: T.muted }}>{day.items.length} khoản</span>
                                      </div>
                                      <p className="text-xs font-semibold mt-0.5" style={{ color: T.ink }}>{mfmt(day.total, hideAmounts)}</p>
                                    </NodeBox>
                                  </button>

                                  {dayOpen && (
                                    <div className="mt-2 pl-5 border-l-2 text-left" style={{ borderColor: T.border }}>
                                      {day.items.map((it) => (
                                        <div key={it.id} className="relative pl-5 pt-2 first:pt-0">
                                          <span className="absolute left-[-1px] top-5 w-5 h-px" style={{ background: T.border }} />
                                          <NodeBox className="w-full max-w-xs" style={{ background: T.page }}>
                                            <p className="text-xs font-medium truncate" style={{ color: T.ink }}>{it.subcategory || "—"}</p>
                                            <p className="text-xs" style={{ color: T.muted }}>{mfmt(it.amount, hideAmounts)}</p>
                                          </NodeBox>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </li></ul>
          </div>
        )}
      </div>
    </div>
  );
}

// ---------- Tab: Budget (lập ngân sách) ----------
// Panel chuyển ngân sách qua lại giữa 2 danh mục (VD: Mua sắm còn dư 84k -> chuyển thẳng
// sang Di chuyển), thay vì phải xoá hạn mức cũ -> chờ về "Chưa phân bổ" -> rồi lập lại hạn
// mức mới cho danh mục kia. Số tiền tối đa được phép chuyển đi = phần "còn lại" (hạn mức
// đã lập trừ đi số đã chi) của danh mục nguồn — phần đã chi rồi thì không thể chuyển đi nữa.
function TransferBudgetModal({ open, fromName, maxAmount, targetOptions, hideAmounts, onConfirm, onCancel }) {
  const [amount, setAmount] = useState("");
  const [to, setTo] = useState("");
  useEffect(() => {
    if (open) { setAmount(""); setTo(""); }
  }, [open, fromName]);
  if (!open) return null;

  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const amountNum = Number(amount) || 0;
  const exceeds = amount !== "" && amountNum > maxAmount;
  const canSubmit = amountNum > 0 && !exceeds && !!to;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(32,38,31,0.45)" }}
      onClick={onCancel}
    >
      <div
        className="rounded-2xl bg-white p-5 w-full max-w-sm"
        style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.25)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold mb-1 ff-serif flex items-center gap-1.5" style={{ color: T.ink, fontSize: 16 }}>
          <ArrowLeftRight size={15} style={{ color: T.sage }} /> Chuyển ngân sách
        </h3>
        <p className="text-xs mb-4 leading-relaxed" style={{ color: T.muted }}>
          Từ <span className="font-medium" style={{ color: T.ink }}>{fromName}</span> — khả dụng để chuyển:{" "}
          <span className="font-semibold" style={{ color: maxAmount > 0 ? T.green : T.rust }}>{mfmt(Math.max(maxAmount, 0), hideAmounts)}</span>
        </p>

        {maxAmount <= 0 ? (
          <p className="text-xs mb-4" style={{ color: T.muted }}>
            Danh mục này không còn khoản dư nào để chuyển đi (đã chi hết hoặc vượt hạn mức).
          </p>
        ) : (
          <div className="space-y-3">
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Số tiền chuyển</label>
              <div className="relative">
                <input
                  type="text" inputMode="numeric" value={formatAmount(amount)}
                  onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                  placeholder="0" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none"
                  style={{ borderColor: exceeds ? T.rust : T.border, color: T.ink, background: T.card }}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
              </div>
              {exceeds && <p className="text-[11px] mt-1" style={{ color: T.rust }}>Vượt quá số tiền khả dụng.</p>}
            </div>
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Chuyển sang danh mục</label>
              <SelectWithDelete value={to} onChange={setTo} options={targetOptions} placeholder="— Chọn danh mục đích —" />
              {targetOptions.length === 0 && (
                <p className="text-[11px] mt-1.5" style={{ color: T.muted }}>Chưa có danh mục nào khác đang được lập ngân sách để chuyển đến.</p>
              )}
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={onCancel} className="rounded-lg border px-3.5 py-2 text-sm font-medium" style={{ borderColor: T.border, color: T.muted, background: T.card }}>
            Hủy
          </button>
          {maxAmount > 0 && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={() => onConfirm({ amount: amountNum, to })}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              style={{ background: T.greenSolid }}
            >
              <ArrowLeftRight size={14} /> Chuyển
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Panel "Thêm vào ngân sách từ Chưa phân bổ": cộng THÊM một khoản vào hạn mức đang có của 1
// danh mục (VD: Ăn uống đang 300k, thêm 200k -> thành 500k) mà KHÔNG cần bấm "Sửa" rồi tự gõ
// lại cả con số mới. Khoản cộng thêm được lấy thẳng từ pool "Chưa phân bổ" (tự giảm theo vì
// "Chưa phân bổ" được tính từ tổng ngân sách đã lập). Số tiền tối đa = "Chưa phân bổ" hiện tại.
function TopUpBudgetModal({ open, categoryName, currentBudget, maxAmount, hideAmounts, onConfirm, onCancel }) {
  const [amount, setAmount] = useState("");
  useEffect(() => {
    if (open) setAmount("");
  }, [open, categoryName]);
  if (!open) return null;

  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const available = Math.max(maxAmount, 0);
  const amountNum = Number(amount) || 0;
  const exceeds = amount !== "" && amountNum > available;
  const canSubmit = amountNum > 0 && !exceeds;
  const submit = () => { if (canSubmit) onConfirm({ amount: amountNum }); };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(32,38,31,0.45)" }}
      onClick={onCancel}
    >
      <div
        className="rounded-2xl bg-white p-5 w-full max-w-sm"
        style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.25)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-sm font-semibold mb-1 ff-serif flex items-center gap-1.5" style={{ color: T.ink, fontSize: 16 }}>
          <PlusCircle size={15} style={{ color: T.sage }} /> Thêm từ chưa phân bổ
        </h3>
        <p className="text-xs mb-4 leading-relaxed" style={{ color: T.muted }}>
          Vào <span className="font-medium" style={{ color: T.ink }}>{categoryName}</span> (hiện {mfmt(currentBudget, hideAmounts)}) — chưa phân bổ khả dụng:{" "}
          <span className="font-semibold" style={{ color: available > 0 ? T.green : T.rust }}>{mfmt(available, hideAmounts)}</span>
        </p>

        {available <= 0 ? (
          <p className="text-xs mb-4" style={{ color: T.muted }}>
            Hiện không còn khoản chưa phân bổ nào để thêm vào danh mục này.
          </p>
        ) : (
          <div>
            <label className="text-xs mb-1 block" style={{ color: T.muted }}>Số tiền thêm vào</label>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <input
                  autoFocus type="text" inputMode="numeric" value={formatAmount(amount)}
                  onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } }}
                  placeholder="0" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none"
                  style={{ borderColor: exceeds ? T.rust : T.border, color: T.ink, background: T.card }}
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
              </div>
              <button
                type="button" onClick={() => setAmount(String(Math.floor(available)))}
                className="rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              >
                Tối đa
              </button>
            </div>
            {exceeds ? (
              <p className="text-[11px] mt-1" style={{ color: T.rust }}>
                Vượt quá số chưa phân bổ — tối đa {mfmt(available, hideAmounts)}.
              </p>
            ) : amountNum > 0 ? (
              <p className="text-[11px] mt-1" style={{ color: T.muted }}>
                Sau khi thêm: {categoryName} {mfmt(currentBudget + amountNum, hideAmounts)} · Chưa phân bổ còn {mfmt(available - amountNum, hideAmounts)}
              </p>
            ) : null}
          </div>
        )}

        <div className="flex justify-end gap-2 mt-5">
          <button type="button" onClick={onCancel} className="rounded-lg border px-3.5 py-2 text-sm font-medium" style={{ borderColor: T.border, color: T.muted, background: T.card }}>
            Hủy
          </button>
          {available > 0 && (
            <button
              type="button"
              disabled={!canSubmit}
              onClick={submit}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-white disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5"
              style={{ background: T.greenSolid }}
            >
              <Plus size={14} /> Thêm
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Lịch sử các lượt "chuyển ngân sách" giữa 2 danh mục trong tháng đang xem — hiển thị gọn bên
// dưới danh sách ngân sách theo danh mục, giống cách "Lịch sử chuyển đổi tiền mặt ⇄ tài khoản"
// hiển thị bên dưới nhật ký ở tab "Ghi chép thu chi". Dùng chung cho cả giao diện Web lẫn App —
// chỉ khác chiều cao tối đa hiển thị trước khi cuộn (App thấp hơn cho vừa màn hình điện thoại).
function BudgetTransferHistory({ transfers, onDelete, hideAmounts, mobile }) {
  const list = transfers || [];
  const maxHeight = mobile ? 220 : 300;
  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="flex items-center gap-1.5 mb-2.5">
        <ArrowLeftRight size={13} style={{ color: T.muted }} />
        <h3 className="text-xs font-medium" style={{ color: T.ink }}>Lịch sử chuyển ngân sách</h3>
      </div>
      {list.length === 0 ? (
        <p className="text-xs py-2" style={{ color: T.muted }}>Chưa có lượt chuyển ngân sách nào trong tháng này.</p>
      ) : (
        <div className={`space-y-2 overflow-y-auto pr-1 ${mobile ? "" : ""}`} style={{ maxHeight }}>
          {list.map((t, idx) => (
            <div
              key={t.id}
              className={`flex items-center gap-2 text-xs ${mobile ? "flex-wrap" : ""}`}
              style={idx < list.length - 1 ? { paddingBottom: 8, borderBottom: `1px solid ${T.border}` } : undefined}
            >
              <span className="shrink-0 ff-mono" style={{ color: T.muted }}>
                {t.date ? `Ngày ${t.date.slice(8, 10)}` : ""}
              </span>
              <span className={`flex items-center gap-1.5 min-w-0 ${mobile ? "w-full order-3 mt-0.5" : "flex-1"}`}>
                <span className="truncate" style={{ color: T.rust }}>{t.from}</span>
                <ArrowLeftRight size={10} style={{ color: T.muted, flexShrink: 0 }} />
                <span className="truncate" style={{ color: T.green }}>{t.to}</span>
              </span>
              <span className="font-semibold shrink-0 ml-auto" style={{ color: T.ink }}>{mfmt(t.amount, hideAmounts)}</span>
              {onDelete && (
                <button onClick={() => onDelete(t.id)} title="Hoàn tác lượt chuyển này" className="shrink-0 p-1 rounded-md" style={{ color: T.muted }}>
                  <Trash2 size={12} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function BudgetTab({ budgets, month, categories, transactions, hideAmounts, viewMode = "web", onAddExpenseCategory, onUpsertBudget, onDeleteBudget, onDeleteCategory, cumulativeUnallocated, budgetTransfers, onTransferBudget, onDeleteBudgetTransfer }) {
  const mobile = viewMode === "app";
  // Dùng chung đúng 1 bộ lọc tháng của toàn app (ở sidebar/thanh trên) — không còn bộ chọn
  // tháng riêng cho tab này nữa, tránh gây rối vì có tới 2 nơi lọc tháng cùng lúc.
  const budgetMonth = month;

  // txMonth KHÔNG loại thẻ tín dụng nữa — "Đã chi" của danh mục dùng budgetAmountOf(t): giao dịch
  // quẹt thẻ ĐÃ trả một phần tính NGAY phần đã trả đó vào "Đã chi" của đúng danh mục gốc, như một
  // khoản "Chuyển khoản" một phần; phần chưa trả vẫn là nợ thẻ, không tính (xem comment ở
  // computeCumulativeUnallocated).
  const txMonth = useMemo(
    () => transactions.filter((t) => t.date.startsWith(budgetMonth)),
    [transactions, budgetMonth]
  );
  const totalIncome = useMemo(() => txMonth.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0), [txMonth]);
  const txExpenseMonth = useMemo(() => txMonth.filter((t) => t.type === "expense"), [txMonth]);
  const spentByCategory = useMemo(() => {
    const map = {};
    txExpenseMonth.forEach((t) => { map[t.category] = (map[t.category] || 0) + budgetAmountOf(t); });
    return map;
  }, [txExpenseMonth]);

  const mb = budgets[budgetMonth] || { total: null, categories: {} };
  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const digitsOnly = (v) => v.replace(/\D/g, "");

  // Bấm "Sửa" trên một dòng ngân sách (thường nằm phía dưới, sau khi đã cuộn xuống xem danh
  // sách) sẽ tự cuộn màn hình lên tới đúng ô form chỉnh sửa ở trên — khỏi phải tự kéo lên lại.
  const catFormRef = useRef(null);
  const scrollToCatForm = () => {
    requestAnimationFrame(() => catFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // Ngân sách tổng của tháng luôn bằng đúng tổng thu nhập tháng đó (khớp với tab "Trực quan dòng tiền"),
  // không còn là con số đặt tay tách biệt — toàn bộ thu nhập là "chiếc bánh" cần phân bổ.
  const totalCatBudget = useMemo(() => Object.values(mb.categories).reduce((s, v) => s + v, 0), [mb]);
  // TRƯỚC (cũ): unallocatedNow = totalIncome(tháng này) − totalCatBudget(tháng này) — reset mỗi tháng.
  // SAU (mới): unallocatedNow = "Chưa phân bổ" LŨY KẾ (kiểu YNAB) tính tới hết tháng này, được
  // App tính sẵn và truyền xuống — cộng dồn phần dư/âm từ các tháng trước.
  const unallocatedNow = cumulativeUnallocated;
  // "Sẵn có để phân bổ" cho tháng này = phần chưa phân bổ lũy kế HIỆN TẠI cộng lại đúng phần
  // đã lập ngân sách trong tháng này (vì unallocatedNow đã trừ phần đó rồi) — tức là tổng số
  // tiền có thể phân bổ TRƯỚC khi lập ngân sách của tháng này.
  const availableToAllocate = unallocatedNow + totalCatBudget;
  const pctAllocated = availableToAllocate > 0
    ? Math.min(100, Math.round((totalCatBudget / availableToAllocate) * 100))
    : (totalCatBudget > 0 ? 100 : 0);

  // ---- category (lv1) budgets ----
  const [catForm, setCatForm] = useState({ category: "", amount: "" });
  const [editingCat, setEditingCat] = useState(null);
  const [addingNewCat, setAddingNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState("");
  // Thứ tự hiển thị các thẻ ngân sách: ưu tiên những danh mục CẦN CHÚ Ý lên trên, không còn theo
  // thứ tự nhập liệu nữa (giống cách sắp xếp ở biểu đồ "Ngân sách so với thực chi" tại tab Tổng
  // quan — xem rankOf trong OverviewTab):
  //   rank 0 = VƯỢT ngân sách (đã chi > hạn mức)                        -> lên ĐẦU
  //   rank 1 = còn ngân sách (đã chi < hạn mức)                         -> ở GIỮA
  //   rank 2 = hết ngân sách (đã chi >= hạn mức, không còn dư, không vượt) -> xuống CUỐI
  // Trong cùng 1 nhóm, giữ nguyên thứ tự tương đối ban đầu (theo thứ tự khoá object). Nhờ vậy khi
  // một khoản chi mới làm 1 danh mục "hết" chuyển thành "vượt", nó sẽ tự nhảy lên đầu danh sách.
  const budgetedCats = useMemo(() => {
    const names = Object.keys(mb.categories);
    const rankOf = (name) => {
      const budget = mb.categories[name];
      const spent = spentByCategory[name] || 0;
      if (spent > budget) return 0;
      if (budget > 0 && spent >= budget) return 2;
      return 1;
    };
    return names
      .map((name, i) => ({ name, i, rank: rankOf(name) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.name);
  }, [mb, spentByCategory]);
  const availableCats = categories.expense.map((c) => c.name).filter((n) => !budgetedCats.includes(n) || n === editingCat);

  // Số tiền TỐI ĐA được phép gõ vào ô "Hạn mức" cho danh mục đang chọn: chính là số "Chưa
  // phân bổ" hiện tại, CỘNG THÊM số tiền đã lỡ gán cho ĐÚNG danh mục đang sửa (nếu có) — vì
  // số đó đã bị trừ khỏi "Chưa phân bổ" rồi, cần cộng lại tạm thời để biết "room" thật sự khi
  // đổi sang một con số mới cho danh mục này (không tính ngân sách của các danh mục khác).
  const maxAllowedAmount = useMemo(() => {
    const addBack = editingCat && mb.categories[editingCat] != null ? mb.categories[editingCat] : 0;
    return unallocatedNow + addBack;
  }, [unallocatedNow, editingCat, mb]);
  const catAmountNum = Number(catForm.amount) || 0;
  const catAmountExceedsMax = catForm.amount !== "" && catAmountNum > maxAllowedAmount;

  useEffect(() => { setCatForm({ category: "", amount: "" }); setEditingCat(null); setAddingNewCat(false); setNewCatName(""); setTransferFrom(null); setTopUpCat(null); }, [budgetMonth]);

  const confirmNewCat = async () => {
    const name = newCatName.trim();
    if (!name) return;
    if (!categories.expense.some((c) => c.name === name)) {
      await onAddExpenseCategory(name);
    }
    setCatForm((f) => ({ ...f, category: name }));
    setAddingNewCat(false); setNewCatName("");
  };

  const submitCatBudget = async (e) => {
    e.preventDefault();
    if (!catForm.category || !catForm.amount) return;
    // Chặn cứng: không cho lưu nếu hạn mức vượt quá số tiền thật sự sẵn có (xem maxAllowedAmount).
    if (catAmountExceedsMax) return;
    // Nếu đang sửa và người dùng đã đổi sang danh mục khác, xoá ngân sách cũ (theo tên cũ)
    // trước khi lưu ngân sách mới dưới tên danh mục vừa chọn — tránh để lại 2 dòng ngân sách.
    if (editingCat && editingCat !== catForm.category) {
      await onDeleteBudget(budgetMonth, editingCat);
    }
    await onUpsertBudget(budgetMonth, catForm.category, Number(catForm.amount));
    setCatForm({ category: "", amount: "" });
    setEditingCat(null);
  };
  const startEditCat = (name) => { setEditingCat(name); setCatForm({ category: name, amount: String(mb.categories[name]) }); scrollToCatForm(); };
  const cancelEditCat = () => { setEditingCat(null); setCatForm({ category: "", amount: "" }); };
  const removeCatBudget = async (name) => {
    await onDeleteBudget(budgetMonth, name);
    if (editingCat === name) cancelEditCat();
  };

  // ---- Chuyển ngân sách qua lại giữa 2 danh mục (VD: Mua sắm còn dư -> Di chuyển) ----
  // Thay vì phải: xoá hạn mức cũ -> chờ về "Chưa phân bổ" -> lập lại hạn mức mới cho danh
  // mục kia, giờ chỉ cần bấm nút chuyển đổi ngay trên từng dòng ngân sách.
  const [transferFrom, setTransferFrom] = useState(null);
  const openTransfer = (name) => setTransferFrom(name);
  const closeTransfer = () => setTransferFrom(null);
  // Số tiền tối đa được phép chuyển đi = phần "còn lại" của danh mục nguồn (hạn mức đã lập
  // trừ đi số đã chi thực tế) — phần đã chi rồi thì không thể chuyển đi được nữa.
  const transferMaxAmount = transferFrom != null
    ? (mb.categories[transferFrom] || 0) - (spentByCategory[transferFrom] || 0)
    : 0;
  const transferTargetOptions = transferFrom != null
    ? budgetedCats.filter((n) => n !== transferFrom).map((n) => ({ value: n, label: n }))
    : [];
  const confirmTransfer = async ({ amount, to }) => {
    const from = transferFrom;
    if (!from || !to || amount <= 0) return;
    if (amount > transferMaxAmount) return;
    await onTransferBudget(budgetMonth, from, to, amount);
    closeTransfer();
  };

  // ---- Thêm vào ngân sách một danh mục từ "Chưa phân bổ" (không cần bấm Sửa) ----
  // Điều kiện: số tiền thêm phải > 0 và <= "Chưa phân bổ" hiện tại (unallocatedNow). Ngân sách
  // mới = hạn mức hiện có + số thêm, ghi bằng đúng 1 lần upsert — "Chưa phân bổ" tự giảm theo.
  const [topUpCat, setTopUpCat] = useState(null);
  const openTopUp = (name) => setTopUpCat(name);
  const closeTopUp = () => setTopUpCat(null);
  const topUpMaxAmount = Math.max(unallocatedNow, 0);
  const confirmTopUp = async ({ amount }) => {
    const name = topUpCat;
    if (!name || !(amount > 0)) return;
    if (amount > topUpMaxAmount) return;
    await onUpsertBudget(budgetMonth, name, (mb.categories[name] || 0) + amount);
    closeTopUp();
  };

  // Lịch sử chuyển ngân sách CHỈ của tháng đang xem (mỗi lượt chuyển gắn với đúng 1 tháng).
  const monthBudgetTransfers = useMemo(
    () => (budgetTransfers || []).filter((t) => t.month === budgetMonth),
    [budgetTransfers, budgetMonth]
  );

  // Xoá hẳn 1 danh mục chi tiêu ngay từ trong dropdown chọn danh mục (dấu X) — cùng kiểu thao
  // tác với tab "Ghi chép thu chi". Nếu danh mục đó đang có hạn mức ngân sách cho tháng này,
  // xoá luôn dòng ngân sách đó trước (tránh để lại ngân sách "mồ côi" không còn danh mục).
  // Các khoản thu/chi đã ghi trước đó KHÔNG bị ảnh hưởng — chỉ là tên đó không còn để chọn nữa.
  // Dùng panel xác nhận riêng của app (ConfirmModal) thay vì window.confirm() của trình duyệt.
  const [confirmDeleteCat, setConfirmDeleteCat] = useState(null);
  const handleDeleteCategory = (name) => {
    if (!onDeleteCategory) return;
    setConfirmDeleteCat(name);
  };
  const performDeleteCategory = async () => {
    const name = confirmDeleteCat;
    setConfirmDeleteCat(null);
    if (!name) return;
    if (mb.categories[name] != null) await onDeleteBudget(budgetMonth, name);
    await onDeleteCategory("expense", name);
    if (catForm.category === name) setCatForm((f) => ({ ...f, category: "" }));
    if (editingCat === name) cancelEditCat();
  };

  return (
    <div className="space-y-5">
      <div className="rounded-2xl bg-white p-5">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h3 className="text-sm font-medium" style={{ color: T.ink }}>Ngân sách và chưa phân bổ — {monthLabel(budgetMonth)}</h3>
        </div>

        <div>
          {availableToAllocate <= 0 && (
            <p className="text-xs mb-3" style={{ color: T.muted }}>
              Số tiền sẵn có để phân bổ (tính lũy kế từ trước tới nay) hiện đang bằng 0 hoặc âm — bạn vẫn có thể lập hạn mức ngân sách và ghi chép chi tiêu bình thường, phần dưới sẽ hiển thị là "Vượt thu nhập" cho đến khi có thêm thu nhập mới hoặc giảm bớt ngân sách ở danh mục khác để bù lại.
            </p>
          )}
          <div className="flex items-baseline justify-between flex-wrap gap-2 mb-2">
            <div>
              <p className="text-xs" style={{ color: T.muted }}>Đã lập ngân sách</p>
              <p className="text-lg font-semibold ff-serif" style={{ color: T.ink }}>{mfmt(totalCatBudget, hideAmounts)}</p>
            </div>
            <div className="text-right">
              <p className="text-xs" style={{ color: T.muted }}>{unallocatedNow < 0 ? "Vượt thu nhập" : "Chưa phân bổ"}</p>
              <p className="text-lg font-semibold ff-serif" style={{ color: unallocatedNow < 0 ? T.rust : T.ink }}>{mfmt(Math.abs(unallocatedNow), hideAmounts)}</p>
            </div>
          </div>
          <div className="h-3 rounded-full overflow-hidden flex" style={{ background: T.page }}>
            <div className="h-full" style={{ width: `${pctAllocated}%`, background: unallocatedNow < 0 ? T.rust : T.green }} />
            {unallocatedNow >= 0 && <div className="h-full" style={{ width: `${100 - pctAllocated}%`, background: T.border }} />}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-5">
        <h3 className="text-sm font-medium mb-3" style={{ color: T.ink }}>Ngân sách theo danh mục — {monthLabel(budgetMonth)}</h3>

        <form onSubmit={submitCatBudget} ref={catFormRef} className="mb-5">
          <div className={mobile ? "grid grid-cols-1 gap-3" : "flex flex-wrap gap-3 items-end"}>
            <div className={mobile ? "w-full" : "flex-1 min-w-[220px]"}>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Danh mục</label>
              {!addingNewCat ? (
                <SelectWithDelete
                  value={catForm.category}
                  onChange={(v) => setCatForm((f) => ({ ...f, category: v }))}
                  options={availableCats.map((n) => ({ value: n, label: n }))}
                  placeholder="— Chọn danh mục —"
                  onDeleteOption={onDeleteCategory ? handleDeleteCategory : undefined}
                  deleteTitle="Xoá danh mục này"
                  onAddNew={() => setAddingNewCat(true)}
                />
              ) : (
                <div className="flex gap-2">
                  <input autoFocus value={newCatName} onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Ví dụ: Sức khỏe" className="flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none" style={inputStyle}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmNewCat(); } }} />
                  <button type="button" onClick={confirmNewCat} className="rounded-lg px-2 text-white" style={{ background: T.greenSolid }}><Check size={16} /></button>
                  <button type="button" onClick={() => { setAddingNewCat(false); setNewCatName(""); }}
                    className="rounded-lg border px-2" style={{ borderColor: T.border, color: T.muted }}><X size={16} /></button>
                </div>
              )}
            </div>
            <div className={mobile ? "w-full" : "flex-1 min-w-[180px]"}>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Hạn mức</label>
              <div className="relative">
                <input type="text" inputMode="numeric" value={formatAmount(catForm.amount)}
                  onChange={(e) => setCatForm((f) => ({ ...f, amount: digitsOnly(e.target.value) }))}
                  placeholder="0" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none" style={catAmountExceedsMax ? { ...inputStyle, borderColor: T.rust } : inputStyle} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
              </div>
            </div>
            <button type="submit" disabled={catAmountExceedsMax} className={`rounded-lg px-4 py-2 text-white text-sm font-medium flex items-center justify-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${mobile ? "w-full" : ""}`} style={{ background: T.inkSolid }}>
              {editingCat ? <Check size={14} /> : <Plus size={14} />} {editingCat ? "Lưu" : "Thêm"}
            </button>
            {editingCat && (
              <button type="button" onClick={cancelEditCat} className={`rounded-lg border px-4 py-2 text-sm ${mobile ? "w-full" : ""}`} style={{ borderColor: T.border, color: T.muted }}>Hủy</button>
            )}
          </div>

          <p className="text-[11px] mt-1.5" style={{ color: catAmountExceedsMax ? T.rust : T.muted }}>
            {catAmountExceedsMax
              ? `Vượt quá số tiền sẵn có — tối đa ${mfmt(Math.max(maxAllowedAmount, 0), hideAmounts)}.`
              : `Sẵn có tối đa: ${mfmt(Math.max(maxAllowedAmount, 0), hideAmounts)}`}
          </p>
        </form>

        <div className="space-y-3">
          {budgetedCats.length === 0 && <p className="text-sm" style={{ color: T.muted }}>Chưa có danh mục nào được đặt hạn mức.</p>}
          {budgetedCats.map((name) => {
            const budget = mb.categories[name];
            const spent = spentByCategory[name] || 0;
            const remaining = budget - spent;
            const over = spent > budget;
            const pctSpent = budget ? Math.min(100, Math.round((spent / budget) * 100)) : 0;
            const color = colorFor(name);
            return (
              <div
                key={name}
                className="p-3 rounded-xl"
                style={
                  over
                    ? { border: `1.5px solid ${T.rust}`, borderLeft: `4px solid ${T.rust}`, background: T.rustSoft }
                    : { border: `1px solid ${T.border}`, borderLeft: `4px solid ${color}` }
                }
              >
                <div className="flex items-center justify-between gap-3 mb-2">
                  <p className="text-sm font-medium truncate flex items-center gap-1.5" style={{ color: T.ink }}>
                    {over && <AlertTriangle size={14} style={{ color: T.rust, flexShrink: 0 }} />}
                    {name} - <span className="italic" style={{ color: T.ink }}>{mfmt(budget, hideAmounts)}</span>
                  </p>
                  <div className="flex items-center gap-1 shrink-0">
                    {over && (
                      <span className="text-[10px] font-semibold px-2 py-1 rounded-full whitespace-nowrap" style={{ background: T.rustSolid, color: "#fff" }}>
                        Vượt ngân sách
                      </span>
                    )}
                    <button onClick={() => openTopUp(name)} title="Thêm vào ngân sách từ chưa phân bổ" className="p-1.5 rounded-md" style={{ color: T.muted }}><PlusCircle size={13} /></button>
                    {budgetedCats.length > 1 && (
                      <button onClick={() => openTransfer(name)} title="Chuyển ngân sách sang danh mục khác" className="p-1.5 rounded-md" style={{ color: T.muted }}><ArrowLeftRight size={13} /></button>
                    )}
                    <button onClick={() => startEditCat(name)} className="p-1.5 rounded-md" style={{ color: T.muted }}><Pencil size={13} /></button>
                    <button onClick={() => removeCatBudget(name)} className="p-1.5 rounded-md" style={{ color: T.muted }}><Trash2 size={13} /></button>
                  </div>
                </div>
                <div className="flex items-baseline justify-between gap-2 mb-1.5">
                  <p className="text-xs" style={{ color: T.muted }}>Đã chi <span className="font-semibold" style={{ color: over ? T.rust : T.ink }}>{mfmt(spent, hideAmounts)}</span></p>
                  <p className="text-xs" style={{ color: T.muted }}>
                    {over ? "Vượt" : "Còn lại"} <span className="font-semibold" style={{ color: over ? T.rust : T.ink }}>{mfmt(Math.abs(remaining), hideAmounts)}</span>
                  </p>
                </div>
                <div className="h-2.5 rounded-full overflow-hidden flex" style={{ background: T.page }}>
                  <div className="h-full" style={{ width: `${pctSpent}%`, background: over ? T.rust : color }} />
                  {!over && <div className="h-full" style={{ width: `${100 - pctSpent}%`, background: T.border }} />}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <BudgetTransferHistory
        transfers={monthBudgetTransfers}
        onDelete={onDeleteBudgetTransfer}
        hideAmounts={hideAmounts}
        mobile={mobile}
      />

      <TopUpBudgetModal
        open={topUpCat != null}
        categoryName={topUpCat}
        currentBudget={topUpCat != null ? (mb.categories[topUpCat] || 0) : 0}
        maxAmount={topUpMaxAmount}
        hideAmounts={hideAmounts}
        onConfirm={confirmTopUp}
        onCancel={closeTopUp}
      />

      <TransferBudgetModal
        open={transferFrom != null}
        fromName={transferFrom}
        maxAmount={transferMaxAmount}
        targetOptions={transferTargetOptions}
        hideAmounts={hideAmounts}
        onConfirm={confirmTransfer}
        onCancel={closeTransfer}
      />

      <ConfirmModal
        open={!!confirmDeleteCat}
        title="Xoá danh mục"
        message={`Xoá danh mục "${confirmDeleteCat}"? Các khoản đã ghi trước đó sẽ không bị ảnh hưởng, chỉ là danh mục này sẽ không còn để chọn nữa.`}
        onConfirm={performDeleteCategory}
        onCancel={() => setConfirmDeleteCat(null)}
      />
    </div>
  );
}

// ---------- Tab 3: Entry log ----------
const NEW_OPTION = "__new__";

// Dropdown tuỳ biến thay cho <select> gốc — cho phép có nút "X" xoá ngay bên cạnh mỗi lựa
// chọn (danh mục / chi tiết), vì <select> gốc của trình duyệt không thể chèn nút bấm vào
// từng dòng. Dùng khi danh sách càng ngày càng dài, cần xoá bớt danh mục không cần nữa.
function SelectWithDelete({ value, onChange, options, placeholder, disabled, onDeleteOption, deleteTitle, addNewLabel, onAddNew }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDocPointerDown = (e) => { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", onDocPointerDown);
    return () => document.removeEventListener("mousedown", onDocPointerDown);
  }, [open]);

  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const selected = options.find((o) => o.value === value);

  return (
    <div ref={wrapRef} style={{ position: "relative" }}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((o) => !o)}
        className="w-full rounded-lg border px-3 py-2 text-sm text-left flex items-center justify-between gap-2 disabled:opacity-50"
        style={inputStyle}
      >
        <span className="truncate" style={{ color: selected ? T.ink : T.muted }}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={14} style={{ color: T.muted, flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
      </button>

      {open && (
        <div
          className="absolute z-20 left-0 right-0 mt-1 rounded-lg overflow-hidden"
          style={{ background: T.card, border: `1px solid ${T.border}`, boxShadow: "0 8px 24px rgba(32,38,31,0.14)" }}
        >
          <div className="max-h-60 overflow-y-auto">
            <button
              type="button"
              onClick={() => { onChange(""); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-sm"
              style={{ color: T.muted, background: !value ? T.page : "transparent" }}
            >
              {placeholder}
            </button>
            {options.map((o) => (
              <div key={o.value} className="flex items-center" style={{ background: value === o.value ? T.page : "transparent" }}>
                <button
                  type="button"
                  onClick={() => { onChange(o.value); setOpen(false); }}
                  className="flex-1 min-w-0 text-left px-3 py-2 text-sm truncate"
                  style={{ color: T.ink }}
                >
                  {o.label}
                </button>
                {onDeleteOption && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); onDeleteOption(o.value); }}
                    title={deleteTitle || "Xoá"}
                    className="shrink-0 w-8 h-full flex items-center justify-center"
                    style={{ color: T.muted }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            ))}
            {options.length === 0 && (
              <p className="px-3 py-2 text-xs" style={{ color: T.muted }}>Chưa có lựa chọn nào.</p>
            )}
          </div>
          {onAddNew && (
            <button
              type="button"
              onClick={() => { onAddNew(); setOpen(false); }}
              className="w-full text-left px-3 py-2 text-sm font-medium"
              style={{ color: T.sage, borderTop: `1px solid ${T.border}` }}
            >
              {addNewLabel || "+ Thêm danh mục mới"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function EntryTab({
  transactions, month, categories, budgets, viewMode = "web", hideAmounts,
  onAddTransaction, onUpdateTransaction, onDeleteTransaction, onAddIncomeCategory, onAddSubcategory,
  onDeleteCategory, onDeleteSubcategory,
  walletBalances, walletTransfers, onAddWalletTransfer, onDeleteWalletTransfer,
  creditCardSettings, creditLedger,
}) {
  const mobile = viewMode === "app";
  const emptyForm = { type: "expense", category: "", subcategory: "", amount: "", date: todayISO(), paymentMethod: "bank" };
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [addingNewCategory, setAddingNewCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [addingNewSub, setAddingNewSub] = useState(false);
  const [newSubName, setNewSubName] = useState("");
  const [confirmDeleteTxId, setConfirmDeleteTxId] = useState(null);
  const [logDateFrom, setLogDateFrom] = useState("");
  const [logDateTo, setLogDateTo] = useState("");
  const [logTypeFilter, setLogTypeFilter] = useState("all"); // "all" | "income" | "expense"
  const [logSearch, setLogSearch] = useState("");

  // ---- Căn chiều cao cột phải (Nhật ký + Lịch sử chuyển đổi) khớp với cột trái (Form + Chuyển
  // đổi ví), CHỈ áp dụng cho bản web. Đo chiều cao thật của cột trái (leftColRef), phần tiêu đề
  // + bộ lọc cố định phía trên nhật ký (journalHeaderRef), và chiều cao THẬT của thẻ "Lịch sử
  // chuyển đổi" (historyCardRef — thẻ này tự đo và khoá chiều cao vừa khít 5 dòng, xem
  // WalletTransferHistory) bằng ResizeObserver, rồi suy ra chiều cao còn lại dành cho vùng cuộn
  // của nhật ký, sao cho: journalHeader + journalScroll + GAP + chiều cao thẻ lịch sử = chiều cao
  // cột trái — tức là cạnh dưới của "Lịch sử chuyển đổi" luôn ngang bằng cạnh dưới của cột trái.
  const leftColRef = useRef(null);
  const journalHeaderRef = useRef(null);
  const historyCardRef = useRef(null);
  const [journalListHeight, setJournalListHeight] = useState(null);
  useEffect(() => {
    if (mobile) return; // bản app: không chỉnh gì, giữ nguyên hành vi cũ
    if (typeof ResizeObserver === "undefined") return;
    const leftEl = leftColRef.current;
    const headerEl = journalHeaderRef.current;
    if (!leftEl || !headerEl) return;
    const recompute = () => {
      const leftHeight = leftEl.offsetHeight;
      const headerHeight = headerEl.offsetHeight;
      const historyHeight = historyCardRef.current?.offsetHeight || WALLET_HISTORY_FALLBACK_HEIGHT;
      if (leftHeight > 0) {
        const available = leftHeight - headerHeight - COLUMN_GAP - historyHeight;
        setJournalListHeight(Math.max(available, 160));
      }
    };
    const ro = new ResizeObserver(recompute);
    ro.observe(leftEl);
    ro.observe(headerEl);
    if (historyCardRef.current) ro.observe(historyCardRef.current);
    recompute();
    return () => ro.disconnect();
  }, [mobile]);

  // Bấm "Sửa" trên một khoản ghi (thường nằm phía dưới, sau khi đã cuộn xuống xem nhật ký)
  // sẽ tự cuộn màn hình lên tới đúng form chỉnh sửa ở trên — khỏi phải tự kéo lên lại.
  const entryFormRef = useRef(null);
  const scrollToEntryForm = () => {
    requestAnimationFrame(() => entryFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  const txMonth = useMemo(() => transactions.filter((t) => t.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date)), [transactions, month]);
  const logFilterMaxDate = useMemo(() => { const end = monthEnd(month); const today = todayISO(); return end < today ? end : today; }, [month]);
  // Lịch sử chuyển đổi tiền mặt ⇄ tài khoản: chỉ hiển thị các lượt của THÁNG ĐANG XEM (khớp
  // với tháng của Nhật ký ở trên) — các tháng khác vẫn được lưu đầy đủ trong walletTransfers,
  // chỉ cần đổi tháng đang xem (bộ chọn tháng chung của trang) là lại thấy ngay.
  const walletTransfersMonth = useMemo(
    () => (walletTransfers || []).filter((w) => w.date.startsWith(month)),
    [walletTransfers, month]
  );
  useEffect(() => { setLogDateFrom(""); setLogDateTo(""); setLogSearch(""); }, [month]);
  // Chuẩn hoá chuỗi để tìm kiếm không phân biệt hoa/thường và không phân biệt dấu tiếng Việt
  // (VD: gõ "ca phe" vẫn tìm ra "Cà phê").
  const normalizeSearch = (s) =>
    (s || "")
      .toString()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d");
  const logSearchTrimmed = logSearch.trim();
  const logSearchNormalized = normalizeSearch(logSearchTrimmed);
  const logSearchDigits = logSearchTrimmed.replace(/\D/g, "");
  const filteredLogTx = useMemo(
    () =>
      txMonth.filter((t) => {
        if (!((!logDateFrom || t.date >= logDateFrom) && (!logDateTo || t.date <= logDateTo) && (logTypeFilter === "all" || t.type === logTypeFilter))) {
          return false;
        }
        if (!logSearchNormalized) return true;
        // Tìm theo từ khoá của danh mục (lv1) hoặc chi tiết (lv2)
        const textMatch =
          normalizeSearch(t.category).includes(logSearchNormalized) ||
          normalizeSearch(t.subcategory || "").includes(logSearchNormalized);
        // Tìm theo số tiền — chỉ áp dụng khi từ khoá có chứa chữ số
        const amountMatch = logSearchDigits.length > 0 && String(t.amount).includes(logSearchDigits);
        return textMatch || amountMatch;
      }),
    [txMonth, logDateFrom, logDateTo, logTypeFilter, logSearchNormalized, logSearchDigits]
  );
  // Xuất ĐÚNG danh sách đang hiển thị trong Nhật ký (đã áp dụng bộ lọc loại/khoảng ngày/tìm
  // kiếm hiện tại) ra file CSV — mở được bằng Excel / Google Sheets để tự phân tích, theo dõi.
  const exportJournalCsv = () => {
    if (filteredLogTx.length === 0) return;
    const header = ["Ngày", "Loại", "Danh mục", "Chi tiết", "Số tiền (đ)", "Hình thức"];
    const rows = filteredLogTx.map((t) => [
      t.date,
      t.type === "income" ? "Thu nhập" : "Chi tiêu",
      t.category,
      t.subcategory || "",
      t.amount,
      t.paymentMethod === "cash" ? "Tiền mặt" : t.paymentMethod === "credit" ? (t.creditPaid ? "Chuyển khoản" : "Thẻ tín dụng") : "Chuyển khoản",
    ]);
    downloadCsv(`nhat-ky-thu-chi_${month}.csv`, header, rows);
  };
  const txByDay = useMemo(() => {
    const groups = [];
    const index = {};
    filteredLogTx.forEach((t) => {
      if (!(t.date in index)) { index[t.date] = groups.length; groups.push({ date: t.date, items: [] }); }
      groups[index[t.date]].items.push(t);
    });
    return groups;
  }, [filteredLogTx]);
  // Danh mục chi tiêu chỉ lấy từ những danh mục ĐÃ được lập ngân sách cho tháng đang chọn
  // (tạo/quản lý danh mục giờ thực hiện ở tab "Lập ngân sách"); thu nhập vẫn dùng danh mục có sẵn.
  const budgetedExpenseNames = useMemo(() => Object.keys((budgets[month] || {}).categories || {}), [budgets, month]);
  const activeCategories = form.type === "income"
    ? categories.income
    : categories.expense.filter((c) => budgetedExpenseNames.includes(c.name));
  const selectedCat = activeCategories.find((c) => c.name === form.category);
  const subOptions = selectedCat ? selectedCat.subs : [];

  const resetForm = () => {
    setForm({ ...emptyForm, date: month + "-" + todayISO().slice(8, 10) });
    setEditingId(null);
    setAddingNewCategory(false); setNewCategoryName("");
    setAddingNewSub(false); setNewSubName("");
  };
  const startEdit = (t) => {
    setEditingId(t.id);
    setForm({ type: t.type, category: t.category, subcategory: t.subcategory, amount: String(t.amount), date: t.date, paymentMethod: t.paymentMethod });
    setAddingNewCategory(false); setNewCategoryName("");
    setAddingNewSub(false); setNewSubName("");
    scrollToEntryForm();
  };
  // Bấm icon thùng rác KHÔNG xoá ngay — chỉ mở panel xác nhận (xem ConfirmModal ở cuối component),
  // tránh xoá nhầm giao dịch ngay lập tức không có đường hoàn tác (lỗi từng xảy ra trước đây).
  const removeTx = (id) => setConfirmDeleteTxId(id);
  const deletingTx = confirmDeleteTxId ? transactions.find((t) => t.id === confirmDeleteTxId) : null;

  const confirmNewCategory = async () => {
    const name = newCategoryName.trim();
    if (!name) return;
    if (!categories.income.some((c) => c.name === name)) {
      await onAddIncomeCategory(name);
    }
    setForm((f) => ({ ...f, category: name, subcategory: "" }));
    setAddingNewCategory(false); setNewCategoryName("");
  };

  const confirmNewSub = async () => {
    const name = newSubName.trim();
    if (!name || !form.category) return;
    await onAddSubcategory(form.type, form.category, name);
    setForm((f) => ({ ...f, subcategory: name }));
    setAddingNewSub(false); setNewSubName("");
  };

  // Xoá 1 danh mục / chi tiết ngay từ trong dropdown — vì danh sách càng ngày càng dài.
  // Có hỏi xác nhận trước vì đây là thao tác không thể hoàn tác (các khoản đã ghi trước đó
  // vẫn giữ nguyên, không bị xoá theo — chỉ là tên đó không còn xuất hiện để chọn nữa).
  // Dùng chung 1 panel xác nhận (ConfirmModal) cho cả 2 trường hợp danh mục / chi tiết, thay
  // vì window.confirm() mặc định của trình duyệt.
  const [confirmDeleteItem, setConfirmDeleteItem] = useState(null); // { kind: "category" | "subcategory", name } | null
  const handleDeleteCategory = (name) => {
    if (!onDeleteCategory) return;
    setConfirmDeleteItem({ kind: "category", name });
  };
  const handleDeleteSubcategory = (name) => {
    if (!onDeleteSubcategory || !form.category) return;
    setConfirmDeleteItem({ kind: "subcategory", name });
  };
  const performConfirmedDelete = async () => {
    const item = confirmDeleteItem;
    setConfirmDeleteItem(null);
    if (!item) return;
    if (item.kind === "category") {
      await onDeleteCategory(form.type, item.name);
      if (form.category === item.name) setForm((f) => ({ ...f, category: "", subcategory: "" }));
    } else {
      await onDeleteSubcategory(form.type, form.category, item.name);
      if (form.subcategory === item.name) setForm((f) => ({ ...f, subcategory: "" }));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.category || !form.amount || !form.date) return;
    if (form.date > todayISO()) return;
    if (insufficientWallet || insufficientCredit) return;
    const record = { type: form.type, date: form.date, category: form.category, subcategory: form.subcategory, amount: Number(form.amount), paymentMethod: form.paymentMethod };
    if (editingId) await onUpdateTransaction(editingId, record);
    else await onAddTransaction(record);
    resetForm();
  };
  // Khi ghi một khoản CHI, không được phép vượt quá số dư hiện có của đúng ví (tiền mặt / tài
  // khoản) đang chọn — tránh để ví bị âm. Nếu đang SỬA một khoản chi cũ dùng CÙNG ví, cộng lại
  // đúng số tiền cũ vào "số dư khả dụng" trước khi so sánh, vì số tiền cũ đó đã bị trừ vào ví rồi.
  // (Thẻ tín dụng KHÔNG nằm trong walletBalances — xem khối riêng insufficientCredit bên dưới.)
  const originalTx = editingId ? transactions.find((t) => t.id === editingId) : null;
  const walletKey = form.paymentMethod === "cash" ? "cash" : "bank";
  const availableInWallet = useMemo(() => {
    if (!walletBalances) return Infinity;
    let base = walletBalances[walletKey];
    if (originalTx && originalTx.type === "expense" && originalTx.paymentMethod === walletKey) {
      base += originalTx.amount;
    }
    return base;
  }, [walletBalances, walletKey, originalTx]);
  const insufficientWallet = form.type === "expense" && form.paymentMethod !== "credit" && !!walletBalances && Number(form.amount) > availableInWallet;
  // Hạn mức thẻ tín dụng: tính theo DƯ NỢ LŨY KẾ THẬT tới hết ngày `form.date` (để backdate vẫn
  // đúng) — gồm cả sổ cái trả nợ/hoàn tiền/điều chỉnh (xem computeCreditDebt), KHÔNG chỉ riêng
  // kỳ sao kê chứa ngày đó như bản cũ (trừ chính giao dịch đang sửa, nếu có) — bỏ qua nếu chưa
  // đặt hạn mức.
  const creditDebtAsOfDate = useMemo(() => {
    if (form.paymentMethod !== "credit" || !form.date) return 0;
    return computeCreditDebt(transactions, creditLedger, form.date, editingId);
  }, [transactions, creditLedger, form.paymentMethod, form.date, editingId]);
  const creditAvailable = creditCardSettings.limit != null ? creditCardSettings.limit - creditDebtAsOfDate : Infinity;
  const insufficientCredit = form.type === "expense" && form.paymentMethod === "credit" && creditCardSettings.limit != null && Number(form.amount) > creditAvailable;
  // Chỉ hợp lệ khi có đủ danh mục, số tiền, và ngày — phần chi tiết (subcategory) không bắt buộc.
  const canSubmit = !!form.category && !!form.amount && Number(form.amount) > 0 && !!form.date && form.date <= todayISO() && !insufficientWallet && !insufficientCredit;

  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const handleAmountChange = (e) => {
    const digits = e.target.value.replace(/\D/g, "");
    setForm((f) => ({ ...f, amount: digits }));
  };

  return (
    <div className={`grid gap-5 items-start ${mobile ? "grid-cols-1" : "grid-cols-5"}`}>
      <div ref={leftColRef} className={mobile ? "space-y-4" : "col-span-2 space-y-4"}>
      <form onSubmit={submit} ref={entryFormRef} className="rounded-2xl bg-white p-5 h-fit space-y-4">
        <h3 className="text-sm font-medium" style={{ color: T.ink }}>{editingId ? "Sửa khoản ghi" : "Ghi thu / chi mới"}</h3>

        <div className="flex rounded-lg overflow-hidden text-sm" style={{ border: `1px solid ${T.border}` }}>
          {["expense", "income"].map((t) => (
            <button type="button" key={t} onClick={() => { setForm((f) => ({ ...f, type: t, category: "", subcategory: "", paymentMethod: t === "income" && f.paymentMethod === "credit" ? "bank" : f.paymentMethod })); setAddingNewCategory(false); setAddingNewSub(false); }}
              className="flex-1 py-2 font-medium transition-colors"
              style={form.type === t ? { background: t === "income" ? T.greenSolid : T.rustSolid, color: "#fff" } : { background: T.card, color: T.muted }}>
              {t === "income" ? "Thu nhập" : "Chi tiêu"}
            </button>
          ))}
        </div>

        <div>
          <label className="text-xs mb-1 block" style={{ color: T.muted }}>Hình thức</label>
          <div className="flex rounded-lg overflow-hidden" style={{ border: `1px solid ${T.border}` }}>
            {[
              { key: "bank", label: "Chuyển khoản", icon: Landmark },
              { key: "cash", label: "Tiền mặt", icon: Banknote },
              // Thẻ tín dụng chỉ có nghĩa khi CHI tiêu — quẹt thẻ để "nhận thu nhập" là vô lý,
              // nên ẩn hẳn lựa chọn này khi đang ghi khoản thu (xem auto-reset ở nút Thu/Chi).
              ...(form.type === "expense" ? [{ key: "credit", label: "Thẻ tín dụng", icon: CreditCard }] : []),
            ].map((opt) => {
              const Icon = opt.icon;
              const active = form.paymentMethod === opt.key;
              return (
                <button type="button" key={opt.key} onClick={() => setForm((f) => ({ ...f, paymentMethod: opt.key }))}
                  className="flex-1 py-2.5 text-[11px] font-semibold transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                  style={active ? { background: T.inkSolid, color: "#fff" } : { background: T.card, color: T.muted }}>
                  <Icon size={12} className="shrink-0" /> {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="text-xs mb-1 block" style={{ color: T.muted }}>Danh mục</label>
          {!addingNewCategory ? (
            <SelectWithDelete
              value={form.category}
              onChange={(v) => setForm((f) => ({ ...f, category: v, subcategory: "" }))}
              options={activeCategories.map((c) => ({ value: c.name, label: c.name }))}
              placeholder="— Chọn danh mục —"
              onDeleteOption={onDeleteCategory ? handleDeleteCategory : undefined}
              deleteTitle="Xoá danh mục này"
              onAddNew={form.type === "income" ? () => setAddingNewCategory(true) : undefined}
            />
          ) : (
            <div className="flex gap-2">
              <input autoFocus value={newCategoryName} onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Ví dụ: Cho thuê nhà" className="flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none" style={inputStyle}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmNewCategory(); } }} />
              <button type="button" onClick={confirmNewCategory} className="rounded-lg px-2 text-white" style={{ background: T.greenSolid }}><Check size={16} /></button>
              <button type="button" onClick={() => { setAddingNewCategory(false); setNewCategoryName(""); }}
                className="rounded-lg border px-2" style={{ borderColor: T.border, color: T.muted }}><X size={16} /></button>
            </div>
          )}
          {form.type === "expense" && activeCategories.length === 0 && (
            <p className="text-xs mt-1.5" style={{ color: T.muted }}>Chưa có danh mục nào được lập ngân sách cho tháng này. Vào tab "Lập ngân sách" để thêm danh mục trước.</p>
          )}
        </div>

        <div>
          <label className="text-xs mb-1 block" style={{ color: T.muted }}>Chi tiết</label>
          {!addingNewSub ? (
            <SelectWithDelete
              value={form.subcategory}
              disabled={!form.category}
              onChange={(v) => setForm((f) => ({ ...f, subcategory: v }))}
              options={subOptions.map((s) => ({ value: s, label: s }))}
              placeholder={form.category ? "— Chọn chi tiết (không bắt buộc) —" : "— Chọn danh mục trước —"}
              onDeleteOption={onDeleteSubcategory ? handleDeleteSubcategory : undefined}
              deleteTitle="Xoá chi tiết này"
              onAddNew={form.category ? () => setAddingNewSub(true) : undefined}
            />
          ) : (
            <div className="flex gap-2">
              <input autoFocus value={newSubName} onChange={(e) => setNewSubName(e.target.value)}
                placeholder="Ví dụ: Mua giày" className="flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none" style={inputStyle}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); confirmNewSub(); } }} />
              <button type="button" onClick={confirmNewSub} className="rounded-lg px-2 text-white" style={{ background: T.greenSolid }}><Check size={16} /></button>
              <button type="button" onClick={() => { setAddingNewSub(false); setNewSubName(""); }}
                className="rounded-lg border px-2" style={{ borderColor: T.border, color: T.muted }}><X size={16} /></button>
            </div>
          )}
        </div>

        <div>
          <label className="text-xs mb-1 block" style={{ color: T.muted }}>Số tiền</label>
          <div className="relative">
            <input
              type="text" inputMode="numeric" value={formatAmount(form.amount)} onChange={handleAmountChange}
              placeholder="0" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none" style={inputStyle} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
          </div>
          {insufficientWallet && (
            <p className="text-[11px] mt-1.5" style={{ color: T.rust }}>
              {walletKey === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư — hiện chỉ còn {mfmt(availableInWallet, hideAmounts)}.
            </p>
          )}
          {insufficientCredit && (
            <p className="text-[11px] mt-1.5" style={{ color: T.rust }}>
              Vượt hạn mức khả dụng của thẻ tín dụng — hiện chỉ còn {mfmt(creditAvailable, hideAmounts)}.
            </p>
          )}
        </div>

        <div>
          <label className="text-xs mb-1 block" style={{ color: T.muted }}>Ngày</label>
          <DateInputVN
            value={form.date}
            max={todayISO()}
            onChange={(e) => {
              const v = e.target.value;
              setForm((f) => ({ ...f, date: v > todayISO() ? todayISO() : v }));
            }}
            wrapperClassName="w-full"
            fieldClassName="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none"
            style={inputStyle}
          />
        </div>

        <div className="flex gap-2 pt-1">
          <button type="submit" disabled={!canSubmit} className="flex-1 rounded-lg text-white text-sm font-medium py-2.5 flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed" style={{ background: T.inkSolid }}>
            <Check size={15} /> {editingId ? "Lưu thay đổi" : "Lưu khoản ghi"}
          </button>
          {editingId && (<button type="button" onClick={resetForm} className="rounded-lg border px-3 text-sm" style={{ borderColor: T.border, color: T.muted }}>Hủy</button>)}
        </div>
      </form>

      <WalletTransferPanel walletBalances={walletBalances} onAddWalletTransfer={onAddWalletTransfer} hideAmounts={hideAmounts} mobile={mobile} />
      </div>

      <div className={mobile ? "space-y-4" : "col-span-3 space-y-4"}>
      <div className="rounded-2xl bg-white overflow-hidden">
        <div ref={journalHeaderRef} className="p-4" style={{ borderBottom: `1px solid ${T.border}` }}>
          <div className="flex items-center justify-between gap-2 mb-3">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Nhật ký {monthLabel(month)}</h3>
            {/* Nút xuất CSV CHỈ hiện ở bản Web — vì file tải về sẽ nằm gọn trong thư mục
                "Downloads" của trình duyệt máy tính. Trên "app" (mobile), trình duyệt di động
                không có nơi lưu trữ file rõ ràng để người dùng dễ tìm lại, nên ẩn nút này đi. */}
            {!mobile && (
              <button
                type="button"
                onClick={exportJournalCsv}
                disabled={filteredLogTx.length === 0}
                title="Xuất file CSV (mở bằng Excel/Google Sheets) để tự phân tích, theo dõi"
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              >
                <Download size={13} /> Xuất CSV
              </button>
            )}
          </div>
          <div className="relative mb-2.5">
            <Search size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Tìm theo danh mục, chi tiết hoặc số tiền..."
              className="w-full rounded-lg border pl-8 pr-8 py-2 text-sm focus:outline-none"
              style={{ borderColor: T.border, color: T.ink, background: T.card }}
            />
            {logSearch && (
              <button
                type="button"
                onClick={() => setLogSearch("")}
                aria-label="Xoá tìm kiếm"
                className="absolute"
                style={{ right: 8, top: "50%", transform: "translateY(-50%)", color: T.muted }}
              >
                <X size={14} />
              </button>
            )}
          </div>
          <div className={`flex gap-2 ${mobile ? "flex-col" : "items-center justify-between flex-wrap"}`}>
            <div className={`inline-flex rounded-full p-0.5 gap-0.5 ${mobile ? "w-full" : ""}`} style={{ background: T.border }}>
              {[
                { key: "all", label: "Tất cả" },
                { key: "income", label: "Thu nhập" },
                { key: "expense", label: "Chi tiêu" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setLogTypeFilter(opt.key)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-full whitespace-nowrap ${mobile ? "flex-1" : ""}`}
                  style={{
                    border: "none", cursor: "pointer",
                    background: logTypeFilter === opt.key ? T.inkSolid : "transparent",
                    color: logTypeFilter === opt.key ? "#fff" : T.muted,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <div className={`flex items-center gap-1.5 text-xs ${mobile ? "w-full" : ""}`} style={{ color: T.muted }}>
              <span className="shrink-0">Từ</span>
              <DateInputVN
                value={logDateFrom}
                min={`${month}-01`}
                max={logDateTo || logFilterMaxDate}
                onChange={(e) => setLogDateFrom(e.target.value > logFilterMaxDate ? logFilterMaxDate : e.target.value)}
                wrapperClassName={mobile ? "flex-1 min-w-0" : "w-[118px]"}
                fieldClassName="w-full rounded-lg border px-2 py-1 text-xs focus:outline-none"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              />
              <span className="shrink-0">đến</span>
              <DateInputVN
                value={logDateTo}
                min={logDateFrom || `${month}-01`}
                max={logFilterMaxDate}
                onChange={(e) => setLogDateTo(e.target.value > logFilterMaxDate ? logFilterMaxDate : e.target.value)}
                wrapperClassName={mobile ? "flex-1 min-w-0" : "w-[118px]"}
                fieldClassName="w-full rounded-lg border px-2 py-1 text-xs focus:outline-none"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              />
            </div>
          </div>
        </div>
        {viewMode === "app" ? (
          <div className="p-3 space-y-4" style={{ maxHeight: MOBILE_JOURNAL_MAX_HEIGHT, overflowY: "auto" }}>
            {txByDay.length === 0 && (
              <p className="text-sm text-center py-10" style={{ color: T.muted }}>
                {logSearchTrimmed ? "Không tìm thấy khoản ghi nào phù hợp." : "Chưa có khoản ghi nào trong khoảng thời gian này."}
              </p>
            )}
            {txByDay.map((g) => (
              <div key={g.date}>
                <div className="flex items-center justify-between px-1 mb-2">
                  <h4 className="text-sm font-semibold ff-serif" style={{ color: T.ink }}>{dayLabel(g.date)}</h4>
                  <span className="text-xs" style={{ color: T.muted }}>{g.items.length} khoản</span>
                </div>
                <div className="space-y-2.5">
                  {g.items.map((t) => (
                    <div key={t.id} className="rounded-2xl bg-white p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium min-w-0 truncate flex-1" style={{ color: T.ink }}>
                          {t.category}{t.subcategory ? ` · ${t.subcategory}` : ""}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          <button onClick={() => startEdit(t)} className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ border: `1px solid ${T.border}`, color: T.muted }}><Pencil size={13} /></button>
                          <button onClick={() => removeTx(t.id)} className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ border: `1px solid ${T.border}`, color: T.muted }}><Trash2 size={13} /></button>
                        </div>
                      </div>
                      <div className="h-1 rounded-full mt-3 mb-2.5" style={{ background: t.type === "income" ? T.green : T.rust, opacity: 0.85, width: "100%" }} />
                      <div className="flex items-center justify-between">
                        <p className="text-sm font-semibold" style={{ color: t.type === "income" ? T.green : T.rust }}>
                          {t.type === "income" ? "+" : "-"}{mfmt(t.amount, hideAmounts)}
                        </p>
                        <PaymentMethodBadge method={t.paymentMethod} creditPaid={t.creditPaid} creditPaidAmount={t.creditPaidAmount} amount={t.amount} hideAmounts={hideAmounts} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ height: journalListHeight || 560, overflowY: "auto" }}>
            {filteredLogTx.length === 0 && (
              <p className="text-sm text-center py-10" style={{ color: T.muted }}>
                {logSearchTrimmed ? "Không tìm thấy khoản ghi nào phù hợp." : "Chưa có khoản ghi nào trong khoảng thời gian này."}
              </p>
            )}
            {filteredLogTx.map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-4 py-3" style={{ borderBottom: `1px solid ${T.border}` }}>
                <span className="w-1.5 h-8 rounded-full shrink-0" style={{ background: t.type === "income" ? T.green : T.rust }} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium truncate" style={{ color: T.ink }}>{t.category}{t.subcategory ? ` · ${t.subcategory}` : ""}</p>
                  <p className="text-xs" style={{ color: T.muted }}>{formatDateVN(t.date)}</p>
                </div>
                <PaymentMethodBadge method={t.paymentMethod} creditPaid={t.creditPaid} creditPaidAmount={t.creditPaidAmount} amount={t.amount} hideAmounts={hideAmounts} />
                <p className="text-sm font-semibold shrink-0" style={{ color: t.type === "income" ? T.green : T.rust }}>
                  {t.type === "income" ? "+" : "-"}{mfmt(t.amount, hideAmounts)}
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  <button onClick={() => startEdit(t)} className="p-1.5 rounded-md" style={{ color: T.muted }}><Pencil size={14} /></button>
                  <button onClick={() => removeTx(t.id)} className="p-1.5 rounded-md" style={{ color: T.muted }}><Trash2 size={14} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <WalletTransferHistory walletTransfers={walletTransfersMonth} month={month} onDeleteWalletTransfer={onDeleteWalletTransfer} hideAmounts={hideAmounts} mobile={mobile} containerRef={historyCardRef} />
      </div>

      <ConfirmModal
        open={!!confirmDeleteItem}
        title={confirmDeleteItem?.kind === "subcategory" ? "Xoá chi tiết" : "Xoá danh mục"}
        message={
          confirmDeleteItem?.kind === "subcategory"
            ? `Xoá chi tiết "${confirmDeleteItem?.name}"? Các khoản đã ghi trước đó sẽ không bị ảnh hưởng.`
            : `Xoá danh mục "${confirmDeleteItem?.name}"? Các khoản đã ghi trước đó sẽ không bị ảnh hưởng, chỉ là danh mục này sẽ không còn để chọn nữa.`
        }
        onConfirm={performConfirmedDelete}
        onCancel={() => setConfirmDeleteItem(null)}
      />

      <ConfirmModal
        open={!!confirmDeleteTxId}
        title="Xoá khoản ghi"
        message={
          deletingTx
            ? `Xoá "${deletingTx.category}${deletingTx.subcategory ? ` · ${deletingTx.subcategory}` : ""}" ngày ${formatDateVN(deletingTx.date)} (${deletingTx.type === "income" ? "+" : "-"}${mfmt(deletingTx.amount, hideAmounts)})? Không thể hoàn tác.`
            : "Xoá khoản ghi này? Không thể hoàn tác."
        }
        onConfirm={async () => {
          const id = confirmDeleteTxId;
          setConfirmDeleteTxId(null);
          if (editingId === id) { setEditingId(null); setForm(emptyForm); }
          await onDeleteTransaction(id);
        }}
        onCancel={() => setConfirmDeleteTxId(null)}
      />
    </div>
  );
}

// ---------- Ví tiền: badge hình thức thanh toán + panel chuyển đổi tiền mặt <-> ngân hàng ----------
// "creditPaid": CHỈ có ý nghĩa khi method==="credit" — true khi khoản quẹt thẻ này đã được gộp
// thanh toán ở panel "Chức năng thẻ" của tab Thẻ tín dụng (xem payCreditTransactions). Một khi đã
// thanh toán, badge hiện ĐÚNG NHƯ một giao dịch "Chuyển khoản" bình thường (chỉ còn 3 hình thức:
// Tiền mặt / Thẻ tín dụng / Chuyển khoản — không có nhãn riêng thứ 4) — khớp với việc khoản này
// giờ cũng được tính vào ngân sách danh mục như "Chuyển khoản" thật (xem comment ở
// computeCumulativeUnallocated). KHÔNG đổi giá trị paymentMethod gốc trong DB — "Lịch sử thẻ tín
// dụng" ở tab Thẻ tín dụng vẫn nhận ra và liệt kê đúng như cũ.
// "creditPaidAmount"/"amount": chỉ dùng khi method==="credit" & chưa trả đủ, để hiện thêm nhãn
// "đã trả X/Y" ngay trên badge — cho biết giao dịch này đã được trả MỘT PHẦN (đã tính phần đó vào
// ngân sách danh mục gốc rồi), phần còn lại vẫn là nợ thẻ tín dụng (xem payCreditTransactions).
function PaymentMethodBadge({ method, creditPaid, creditPaidAmount = 0, amount = 0, hideAmounts }) {
  const cfg = {
    cash: { Icon: Banknote, label: "Tiền mặt", bg: T.oliveSoft, fg: T.olive },
    credit: { Icon: CreditCard, label: "Thẻ tín dụng", bg: T.sageSoft, fg: T.sage },
    bank: { Icon: Landmark, label: "Chuyển khoản", bg: T.greenSoft, fg: T.green },
  };
  const key = method === "credit" && creditPaid ? "bank" : method;
  const { Icon, label, bg, fg } = cfg[key] || cfg.bank;
  const isPartial = method === "credit" && !creditPaid && creditPaidAmount > 0;
  return (
    <span
      className="inline-flex items-center gap-1 text-[10.5px] font-semibold px-2 py-1 rounded-full shrink-0"
      style={{ background: bg, color: fg }}
    >
      <Icon size={11} /> {label}{isPartial ? ` (đã trả ${hideAmounts ? "•" : mfmt(creditPaidAmount, false).replace(/\s?đ$/, "")}/${hideAmounts ? "•" : mfmt(amount, false).replace(/\s?đ$/, "")})` : ""}
    </span>
  );
}

// Panel nhỏ để "rút tiền mặt" / "nộp tiền vào tài khoản" — chuyển đổi qua lại giữa 2 ví,
// không đổi tổng số dư. Đặt ngay dưới form "Ghi thu / chi mới".
function WalletTransferPanel({ walletBalances, onAddWalletTransfer, hideAmounts, mobile }) {
  const [direction, setDirection] = useState("bank_to_cash"); // rút tiền mặt (mặc định) hoặc nộp vào tài khoản
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  if (!walletBalances) return null;

  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const formatAmount = (raw) => (raw ? Number(raw).toLocaleString("vi-VN") : "");
  const amountNum = Number(amount) || 0;
  const sourceBalance = direction === "bank_to_cash" ? walletBalances.bank : walletBalances.cash;
  const insufficientFunds = amountNum > sourceBalance;
  const canSubmit = amountNum > 0 && !insufficientFunds;

  const submit = async (e) => {
    e.preventDefault();
    if (!canSubmit) return;
    setSubmitting(true);
    await onAddWalletTransfer({ direction, amount: amountNum });
    setSubmitting(false);
    setAmount("");
  };

  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="flex items-center gap-1.5 mb-3">
        <ArrowLeftRight size={14} style={{ color: T.muted }} />
        <h3 className="text-sm font-medium" style={{ color: T.ink }}>Chuyển đổi Tiền mặt ⇄ Tài khoản</h3>
      </div>

      <div className={`grid gap-2 mb-3 ${mobile ? "grid-cols-2" : "grid-cols-2"}`}>
        <div className="rounded-xl px-3 py-2.5" style={{ background: T.oliveSoft }}>
          <p className="text-[11px] flex items-center gap-1" style={{ color: T.olive }}><Banknote size={11} /> Tiền mặt</p>
          <p className="text-sm font-semibold mt-0.5" style={{ color: T.ink }}>{mfmt(walletBalances.cash, hideAmounts)}</p>
        </div>
        <div className="rounded-xl px-3 py-2.5" style={{ background: T.greenSoft }}>
          <p className="text-[11px] flex items-center gap-1" style={{ color: T.green }}><Landmark size={11} /> Tài khoản</p>
          <p className="text-sm font-semibold mt-0.5" style={{ color: T.ink }}>{mfmt(walletBalances.bank, hideAmounts)}</p>
        </div>
      </div>

      <form onSubmit={submit} className="space-y-2.5">
        <div className="flex rounded-lg overflow-hidden text-xs" style={{ border: `1px solid ${T.border}` }}>
          <button type="button" onClick={() => setDirection("bank_to_cash")}
            className="flex-1 py-2 font-medium transition-colors flex items-center justify-center gap-1"
            style={direction === "bank_to_cash" ? { background: T.inkSolid, color: "#fff" } : { background: T.card, color: T.muted }}>
            <Landmark size={12} /> → <Banknote size={12} /> Rút tiền mặt
          </button>
          <button type="button" onClick={() => setDirection("cash_to_bank")}
            className="flex-1 py-2 font-medium transition-colors flex items-center justify-center gap-1"
            style={direction === "cash_to_bank" ? { background: T.inkSolid, color: "#fff" } : { background: T.card, color: T.muted }}>
            <Banknote size={12} /> → <Landmark size={12} /> Nộp vào TK
          </button>
        </div>
        <div className="relative">
          <input
            type="text" inputMode="numeric" value={formatAmount(amount)}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))}
            placeholder="Số tiền chuyển đổi" className="w-full rounded-lg border pl-3 pr-9 py-2 text-sm focus:outline-none" style={inputStyle} />
          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs" style={{ color: T.muted }}>đ</span>
        </div>
        {insufficientFunds && (
          <p className="text-[11px]" style={{ color: T.rust }}>Ví nguồn không đủ tiền — hiện chỉ còn {mfmt(sourceBalance, hideAmounts)}, không thể chuyển đổi số tiền lớn hơn.</p>
        )}
        <button type="submit" disabled={!canSubmit || submitting}
          className="w-full rounded-lg text-white text-sm font-medium py-2 flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
          style={{ background: T.inkSolid }}>
          <ArrowLeftRight size={13} /> Xác nhận chuyển đổi
        </button>
      </form>
    </div>
  );
}

// Lịch sử các lượt chuyển đổi tiền mặt <-> tài khoản — hiển thị gọn bên dưới nhật ký tháng.
// Trên bản web: chiều cao thẻ này CỐ ĐỊNH (tự đo, vừa khít 5 dòng) — càng chuyển đổi nhiều thì
// danh sách bên trong tự cuộn dọc, thẻ không phình cao thêm nữa (khớp với cách "Nhật ký" cuộn).
// Trên bản app: giữ nguyên hành vi cũ (chỉ hiện 8 lượt gần nhất, không cuộn) — không đụng tới.
function WalletTransferHistory({ walletTransfers, month, onDeleteWalletTransfer, hideAmounts, mobile, containerRef }) {
  // Số dòng tối đa hiển thị đủ trước khi phải cuộn — bản app giữ đúng kích thước như hiện tại
  // (8 dòng), bản web là 5 dòng.
  const MAX_VISIBLE_ROWS = mobile ? 8 : 5;
  // Khoảng cách giữa các dòng, khớp với class "space-y-1.5" (0.375rem = 6px).
  const ROW_GAP = 6;
  // Padding dưới của thẻ, khớp với class "p-4" (1rem = 16px).
  const PADDING_BOTTOM = 16;

  const cardRef = useRef(null);
  const listRef = useRef(null);
  const rowRef = useRef(null);
  const [fixedHeight, setFixedHeight] = useState(null);

  // Không cắt bớt dữ liệu nữa — hiển thị TẤT CẢ, thẻ giữ chiều cao cố định (vừa khít
  // MAX_VISIBLE_ROWS dòng) và tự cuộn bên trong nếu có nhiều lượt chuyển đổi hơn.
  const recent = walletTransfers || [];

  // Đo trực tiếp trên DOM đã render (tiêu đề + 1 dòng mẫu) để suy ra chiều cao "vừa khít N
  // dòng" — luôn khớp chính xác với font/kích thước thật đang hiển thị, thay vì đoán một con
  // số cố định. Chiều cao này sau khi tính xong sẽ được GIỮ CỐ ĐỊNH: nếu có nhiều hơn
  // MAX_VISIBLE_ROWS lượt chuyển đổi, phần danh sách bên trong tự cuộn thay vì làm thẻ phình
  // cao thêm (áp dụng cho cả bản web lẫn bản app).
  useLayoutEffect(() => {
    const card = cardRef.current;
    const list = listRef.current;
    const row = rowRef.current;
    if (!card || !list || !row) return;
    const recompute = () => {
      const headerBlockHeight = list.getBoundingClientRect().top - card.getBoundingClientRect().top;
      const rowHeight = row.getBoundingClientRect().height;
      if (rowHeight <= 0) return;
      const target =
        headerBlockHeight +
        rowHeight * MAX_VISIBLE_ROWS +
        ROW_GAP * (MAX_VISIBLE_ROWS - 1) +
        PADDING_BOTTOM;
      setFixedHeight(Math.round(target));
    };
    recompute();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(recompute);
    ro.observe(row);
    ro.observe(card);
    return () => ro.disconnect();
  }, [mobile, MAX_VISIBLE_ROWS, recent.length > 0]);

  if (!walletTransfers) return null;

  return (
    <div
      ref={(el) => { cardRef.current = el; if (containerRef) containerRef.current = el; }}
      className="rounded-2xl bg-white p-4 flex flex-col"
      style={{ height: fixedHeight || WALLET_HISTORY_FALLBACK_HEIGHT }}
    >
      <div className="flex items-center gap-1.5 mb-2.5 shrink-0">
        <ArrowLeftRight size={13} style={{ color: T.muted }} />
        <h3 className="text-xs font-medium" style={{ color: T.ink }}>
          Lịch sử chuyển đổi tiền mặt ⇄ tài khoản{month ? ` — ${monthLabel(month)}` : ""}
        </h3>
      </div>
      {recent.length === 0 ? (
        <p className="text-xs py-2" style={{ color: T.muted }}>
          {month ? "Chưa có lượt chuyển đổi nào trong tháng này." : "Chưa có lượt chuyển đổi nào."}
        </p>
      ) : (
        <div ref={listRef} className="space-y-1.5 flex-1 min-h-0 overflow-y-auto pr-1">
          {recent.map((w, idx) => {
            const toCash = w.direction === "bank_to_cash";
            const isLast = idx === recent.length - 1;
            return (
              <div
                key={w.id}
                ref={idx === 0 ? rowRef : undefined}
                className="flex items-center gap-2 text-xs"
                style={!isLast ? { paddingBottom: 6, borderBottom: `1px solid ${T.border}` } : undefined}
              >
                <span className="shrink-0" style={{ color: T.muted }}>{formatDateVN(w.date)}</span>
                <span className="flex items-center gap-1 flex-1 min-w-0" style={{ color: T.ink }}>
                  {toCash ? <Landmark size={11} style={{ color: T.green }} /> : <Banknote size={11} style={{ color: T.olive }} />}
                  <ArrowLeftRight size={10} style={{ color: T.muted }} />
                  {toCash ? <Banknote size={11} style={{ color: T.olive }} /> : <Landmark size={11} style={{ color: T.green }} />}
                </span>
                <span className="font-semibold shrink-0" style={{ color: T.ink }}>{mfmt(w.amount, hideAmounts)}</span>
                {onDeleteWalletTransfer && (
                  <button onClick={() => onDeleteWalletTransfer(w.id)} className="shrink-0 p-1 rounded-md" style={{ color: T.muted }}>
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ---------- Lời chào theo khung giờ (buổi sáng / chiều / tối) ----------
function Greeting({ session, className = "", style }) {
  const [period, setPeriod] = useState(() => getGreetingPeriod());
  // Tự cập nhật lại mỗi phút, phòng trường hợp người dùng mở app xuyên qua mốc chuyển buổi
  // (VD: đang mở app từ 11h59 sáng sang 12h00 trưa) mà không cần tải lại trang.
  useEffect(() => {
    const id = setInterval(() => setPeriod(getGreetingPeriod()), 60 * 1000);
    return () => clearInterval(id);
  }, []);
  const { label, Icon, color } = period;
  return (
    <span className={`ff-sans inline-flex items-center gap-1.5 ${className}`} style={style}>
      <Icon size={16} style={{ color, flexShrink: 0 }} />
      <span className="italic">
        <span className="font-semibold" style={{ color: T.ink }}>{label}</span>,{" "}
        <span className="font-bold" style={{ color: T.ink }}>{displayNameOf(session)}</span>
      </span>
    </span>
  );
}

// ---------- Màn hình Đăng nhập / Đăng ký / Quên mật khẩu / Đặt lại mật khẩu ----------
function AuthScreen({ initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode); // "login" | "register" | "forgot" | "reset"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const passwordInvalid = (mode === "register" || mode === "reset") && password !== "" && !isValidPassword(password);

  const resetMessages = () => { setError(""); setNotice(""); };

  const handleLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email) || !password) { setError("Vui lòng nhập đầy đủ email và mật khẩu."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setSubmitting(false);
    if (err) setError("Email hoặc mật khẩu không đúng.");
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email)) { setError("Email không hợp lệ."); return; }
    if (!displayName.trim()) { setError("Vui lòng nhập tên hiển thị."); return; }
    if (!isValidPassword(password)) { setError(PASSWORD_RULE_HINT); return; }
    if (password !== confirmPassword) { setError("Mật khẩu nhập lại không khớp."); return; }
    setSubmitting(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { display_name: displayName.trim() } },
    });
    setSubmitting(false);
    if (err) { setError(err.message || "Đăng ký thất bại."); return; }
    if (data.session) {
      // Dự án đã tắt xác nhận email -> đăng nhập được ngay.
      return;
    }
    setNotice("Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản trước khi đăng nhập.");
    setMode("login");
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email)) { setError("Email không hợp lệ."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
    });
    setSubmitting(false);
    if (err) { setError(err.message || "Không gửi được email đặt lại mật khẩu."); return; }
    setNotice("Đã gửi email đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục spam).");
  };

  // "Quên mật khẩu" -> tạo mật khẩu MỚI và GHI ĐÈ trực tiếp lên mật khẩu cũ (không có khái
  // niệm "cấp lại"/"chỉnh sửa" mật khẩu cũ) — người dùng bấm vào link trong email, Supabase tự
  // mở app ở đúng trạng thái "reset" (sự kiện PASSWORD_RECOVERY), rồi nhập mật khẩu mới ở đây.
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidPassword(password)) { setError(PASSWORD_RULE_HINT); return; }
    if (password !== confirmPassword) { setError("Mật khẩu nhập lại không khớp."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (err) { setError(err.message || "Không đặt lại được mật khẩu."); return; }
    setNotice("Đặt lại mật khẩu thành công! Bạn đã được đăng nhập bằng mật khẩu mới.");
  };

  const submitHandler = mode === "login" ? handleLogin : mode === "register" ? handleRegister : mode === "forgot" ? handleForgot : handleResetSubmit;

  return (
    <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <FontImport />
      <div className="rounded-2xl bg-white p-6 w-full max-w-sm" style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.14)" }}>
        <div className="mb-5 text-center">
          <div className="ff-serif" style={{ fontWeight: 700, fontSize: 22, color: T.ink }}>Sổ Tài Chính</div>
          <p className="text-xs mt-1" style={{ color: T.muted }}>
            {mode === "login" && "Đăng nhập để tiếp tục"}
            {mode === "register" && "Tạo tài khoản mới"}
            {mode === "forgot" && "Khôi phục mật khẩu"}
            {mode === "reset" && "Đặt mật khẩu mới"}
          </p>
        </div>

        {error && <div className="rounded-lg px-3 py-2 text-xs mb-3" style={{ background: T.rustSoft, color: T.rust }}>{error}</div>}
        {notice && <div className="rounded-lg px-3 py-2 text-xs mb-3" style={{ background: T.greenSoft, color: T.green }}>{notice}</div>}

        <form onSubmit={submitHandler} className="space-y-3">
          {mode !== "reset" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Email</label>
              <div className="relative">
                <Mail size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
                  placeholder="ban@vidu.com" className="w-full rounded-lg border pl-8 pr-3 py-2 text-sm focus:outline-none" style={inputStyle} />
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Tên hiển thị</label>
              <div className="relative">
                <UserCircle2 size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name"
                  placeholder="Tên của bạn" className="w-full rounded-lg border pl-8 pr-3 py-2 text-sm focus:outline-none" style={inputStyle} />
              </div>
            </div>
          )}

          {mode !== "forgot" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>{mode === "reset" ? "Mật khẩu mới" : "Mật khẩu"}</label>
              <div className="relative">
                <Lock size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••" className="w-full rounded-lg border pl-8 pr-9 py-2 text-sm focus:outline-none"
                  style={passwordInvalid ? { ...inputStyle, borderColor: T.rust } : inputStyle} />
                <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute" style={{ right: 8, top: "50%", transform: "translateY(-50%)", color: T.muted }}>
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {(mode === "register" || mode === "reset") && (
                <p className="text-[11px] mt-1" style={{ color: passwordInvalid ? T.rust : T.muted }}>{PASSWORD_RULE_HINT}</p>
              )}
            </div>
          )}

          {(mode === "register" || mode === "reset") && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Nhập lại mật khẩu</label>
              <input type={showPw ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password" placeholder="••••••••" className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={inputStyle} />
            </div>
          )}

          {mode === "login" && (
            <div className="text-right">
              <button type="button" onClick={() => { resetMessages(); setMode("forgot"); }} className="text-xs font-medium" style={{ color: T.sage }}>
                Quên mật khẩu?
              </button>
            </div>
          )}

          <button type="submit" disabled={submitting} className="w-full rounded-lg text-white text-sm font-medium py-2.5 flex items-center justify-center gap-1.5 disabled:opacity-50" style={{ background: T.inkSolid }}>
            {submitting && <Loader2 size={14} className="animate-spin" />}
            {mode === "login" && "Đăng nhập"}
            {mode === "register" && "Đăng ký"}
            {mode === "forgot" && "Gửi email đặt lại mật khẩu"}
            {mode === "reset" && "Lưu mật khẩu mới"}
          </button>
        </form>

        {mode !== "reset" && (
          <p className="text-xs text-center mt-4" style={{ color: T.muted }}>
            {mode === "login" ? (
              <>Chưa có tài khoản?{" "}
                <button onClick={() => { resetMessages(); setMode("register"); }} className="font-semibold" style={{ color: T.sage }}>Đăng ký</button>
              </>
            ) : (
              <>Đã có tài khoản?{" "}
                <button onClick={() => { resetMessages(); setMode("login"); }} className="font-semibold" style={{ color: T.sage }}>Đăng nhập</button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

// ---------- Sidebar (web) — cùng khuôn với sidebar app "Việc Của Tôi" ----------
function Sidebar({ tab, setTab, tabs, txCountThisMonth, month, setMonth, viewMode, onViewChange, hideAmounts, onHideAmountsChange, theme, onToggleTheme }) {
  // "Thu gọn" là trạng thái RIÊNG của Sidebar (giống cách a.zip làm) — không lift lên App, vì
  // phần còn lại của app không cần biết, chỉ cần biết sidebar hiện rộng bao nhiêu để chừa chỗ.
  // Kênh chia sẻ bề rộng đó là 1 CSS variable (--stc-sidebar-w) gắn lên <html>, y hệt cách "theme"
  // dùng class "dark" — App chỉ cần đọc var() này, không cần prop/state thêm.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
  // useLayoutEffect (thay vì useEffect) để áp bề rộng TRƯỚC khi trình duyệt vẽ khung hình đầu
  // tiên — tránh nháy 1 khung hình sai bề rộng khi tải lại trang lúc sidebar đang ở trạng thái thu gọn.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--stc-sidebar-w", `${collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED}px`);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  return (
    <aside
      style={{
        position: "fixed", top: 0, left: 0, bottom: 0, zIndex: 30,
        width: collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED,
        display: "flex", flexDirection: "column",
        background: T.page, borderRight: `1px solid ${T.border}`,
        transition: "width 160ms ease", overflow: "hidden",
      }}
    >
      {/* Hàng đầu: logo + nút thu gọn/mở rộng */}
      <div
        style={{
          height: 56, flexShrink: 0, display: "flex", alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          padding: collapsed ? 0 : "0 8px 0 14px", borderBottom: `1px solid ${T.border}`,
        }}
      >
        {!collapsed && (
          <div className="ff-serif" style={{ fontWeight: 700, fontSize: 16, color: T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            Sổ Tài Chính
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? "Mở rộng" : "Thu gọn"}
          style={{
            border: "none", background: "transparent", cursor: "pointer", color: T.muted,
            display: "flex", alignItems: "center", justifyContent: "center",
            width: 28, height: 28, borderRadius: 6, flexShrink: 0,
          }}
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      {/* Nav dạng pill, cuộn riêng nếu danh sách tab dài */}
      <nav className="ff-sans" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 3 }}>
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              title={collapsed ? t.label : undefined}
              style={{
                display: "flex", alignItems: "center", gap: 10, cursor: "pointer",
                textAlign: "left", padding: collapsed ? "9px 0" : "9px 12px",
                justifyContent: collapsed ? "center" : "flex-start",
                borderRadius: 10, border: `1px solid ${active ? T.border : "transparent"}`,
                background: active ? T.card : "transparent", color: active ? T.ink : T.muted,
                fontWeight: active ? 700 : 600, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden",
              }}
            >
              <Icon size={16} strokeWidth={2.3} style={{ color: active ? T.sage : T.muted, flexShrink: 0 }} />
              {!collapsed && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{t.label}</span>}
            </button>
          );
        })}

        {!collapsed && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700 }}>BỘ LỌC &amp; GIAO DIỆN</div>
            <MonthPicker value={month} onChange={setMonth} className="w-full" />
            <div className="flex gap-1.5 mt-2">
              {IS_DEV && <ViewToggle value={viewMode} onChange={onViewChange} />}
              <AmountVisibilityToggle hidden={hideAmounts} onChange={onHideAmountsChange} full={!IS_DEV} />
            </div>
          </div>
        )}
      </nav>

      {/* Khối cuối: nút chuyển Giao diện Sáng/Tối */}
      <div style={{ padding: 10, borderTop: `1px solid ${T.border}`, flexShrink: 0 }}>
        <button
          type="button"
          onClick={onToggleTheme}
          title={collapsed ? (theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối") : undefined}
          className="ff-sans"
          style={{
            width: "100%", display: "flex", alignItems: "center", gap: 10,
            justifyContent: collapsed ? "center" : "flex-start",
            padding: collapsed ? "9px 0" : "9px 12px", borderRadius: 10, border: `1px solid ${T.border}`,
            background: T.card, color: T.ink, cursor: "pointer", fontSize: 13, fontWeight: 700,
          }}
        >
          {theme === "dark"
            ? <Sun size={16} style={{ color: T.sage, flexShrink: 0 }} />
            : <Moon size={16} style={{ color: T.sage, flexShrink: 0 }} />}
          {!collapsed && <span>{theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối"}</span>}
        </button>
      </div>
    </aside>
  );
}

// ---------- Tab: Người dùng (chỉ admin thấy) ----------
// Danh sách toàn bộ tài khoản đã đăng ký (email, thời điểm tạo, đã xác nhận email chưa),
// cho phép admin: xác nhận email hộ (dành cho app thử nghiệm, người dùng gõ nhầm/không bấm
// link xác nhận), cấp/thu hồi quyền admin cho tài khoản khác, và xoá hẳn 1 tài khoản (kèm
// toàn bộ dữ liệu thu/chi của họ, nhờ "on delete cascade" trong schema). Toàn bộ thao tác đi
// qua các hàm RPC "security definer" (xem schema.sql) — hàm tự kiểm tra quyền admin ngay
// trong Postgres, nên không ai giả mạo được dù có đọc được code phía client.
// Vòng tròn avatar chữ cái đầu — màu suy ra từ email, giống cách "colorFor" tô màu danh mục,
// để mỗi người dùng có 1 màu ổn định, dễ phân biệt khi danh sách dài ra.
function UserAvatar({ email, size = 36 }) {
  const letter = (email || "?").trim().charAt(0).toUpperCase();
  const color = colorFor(email || "");
  return (
    <div
      className="rounded-full flex items-center justify-center shrink-0 font-semibold"
      style={{ width: size, height: size, background: `${color}22`, color, fontSize: size * 0.4 }}
    >
      {letter}
    </div>
  );
}

// Thẻ số liệu ở đầu tab — tổng số tài khoản / số đã xác nhận / số đang chờ xác nhận / số admin.
// Cùng khuôn với KpiCard đang dùng ở tab "Tổng quan" (viền trái màu, giá trị lớn ff-mono),
// để nhìn đồng bộ với phần còn lại của app.
function UserStatCard({ icon: Icon, label, value, accent }) {
  return (
    <div className="rounded-2xl bg-white p-4 h-full" style={{ borderLeft: `3px solid ${accent}` }}>
      <div className="flex items-center gap-2 mb-2">
        <Icon size={15} style={{ color: accent }} />
      </div>
      <p className="text-2xl font-medium ff-mono" style={{ color: T.ink }}>{value}</p>
      <p className="text-xs mt-0.5" style={{ color: T.muted }}>{label}</p>
    </div>
  );
}

function UsersTab({ currentUserId, viewMode = "web" }) {
  const mobile = viewMode === "app";
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadErr, setLoadErr] = useState("");
  const [actionErr, setActionErr] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [confirmDelete, setConfirmDelete] = useState(null); // { id, email } | null
  const [roleFilter, setRoleFilter] = useState("all"); // "all" | "user" | "admin"
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 5;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadErr("");
    const { data, error } = await supabase.rpc("list_all_profiles");
    if (error) { setLoadErr(error.message); setLoading(false); return; }
    setRows(data || []);
    setLoading(false);
  }, []);
  useEffect(() => { load(); }, [load]);

  const runAction = async (id, fn) => {
    setActionErr("");
    setBusyId(id);
    const { error } = await fn();
    if (error) setActionErr(error.message);
    else await load();
    setBusyId(null);
  };

  const confirmEmail = (id) => runAction(id, () => supabase.rpc("confirm_user_email", { target_user_id: id }));
  const toggleAdmin = (id, role) => runAction(id, () => supabase.rpc("set_user_role", { target_user_id: id, new_role: role === "admin" ? "user" : "admin" }));
  const performDelete = async () => {
    const target = confirmDelete;
    setConfirmDelete(null);
    if (target) await runAction(target.id, () => supabase.rpc("delete_user_account", { target_user_id: target.id }));
  };

  // Định dạng gọn: "9 Thg 4, 2026 · 15:44" thay vì chuỗi mặc định dài dòng của trình duyệt.
  const fmtDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return `${dayLabel(localISODate(d))} · ${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
  };

  const confirmedCount = rows.filter((u) => !!u.email_confirmed_at).length;
  const pendingCount = rows.length - confirmedCount;
  const adminCount = rows.filter((u) => u.role === "admin").length;

  // Chuẩn hoá chuỗi để tìm không phân biệt hoa/thường và không phân biệt dấu tiếng Việt
  // (VD: gõ "thang" vẫn tìm ra "Thắng") — cùng cách EntryTab đang xử lý ô tìm kiếm nhật ký.
  const normalizeSearch = (s) =>
    (s || "").toString().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  const searchNormalized = normalizeSearch(search.trim());

  const filteredRows = useMemo(() => {
    return rows.filter((u) => {
      if (roleFilter !== "all" && u.role !== roleFilter) return false;
      if (!searchNormalized) return true;
      return (
        normalizeSearch(u.email).includes(searchNormalized) ||
        normalizeSearch(u.display_name || "").includes(searchNormalized)
      );
    });
  }, [rows, roleFilter, searchNormalized]);

  useEffect(() => { setPage(1); }, [roleFilter, searchNormalized]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pageSafe = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((pageSafe - 1) * PAGE_SIZE, pageSafe * PAGE_SIZE);

  return (
    <div className="space-y-4">
      {actionErr && (
        <div className="rounded-lg px-3 py-2 text-xs flex items-center gap-1.5" style={{ background: T.rustSoft, color: T.rust }}>
          <AlertTriangle size={13} className="shrink-0" /> {actionErr}
        </div>
      )}

      {!loading && !loadErr && rows.length > 0 && (
        <div className={`grid gap-3 items-stretch ${mobile ? "grid-cols-2" : "grid-cols-4"}`}>
          <UserStatCard icon={Users} label="Tổng tài khoản" value={rows.length} accent={T.sage} />
          <UserStatCard icon={MailCheck} label="Đã xác nhận email" value={confirmedCount} accent={T.sage} />
          <UserStatCard icon={Mail} label="Chờ xác nhận" value={pendingCount} accent={pendingCount > 0 ? T.olive : T.muted} />
          <UserStatCard icon={ShieldCheck} label="Quản trị viên" value={adminCount} accent={T.rust} />
        </div>
      )}

      <div className="rounded-2xl bg-white p-4">
        <div className={mobile ? "space-y-2.5 mb-3" : "flex items-center justify-between gap-2 mb-3"}>
          <h3 className="text-sm font-medium flex items-center gap-1.5 shrink-0" style={{ color: T.ink }}>
            <Users size={15} style={{ color: T.sage }} /> Danh sách người dùng
          </h3>
          <div className={mobile ? "space-y-2" : "flex items-center gap-2"}>
            <div className="relative">
              <Search size={13} style={{ color: T.muted, position: "absolute", left: 9, top: "50%", transform: "translateY(-50%)" }} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên hoặc email..."
                className={`rounded-lg border pl-7 pr-7 py-1.5 text-xs focus:outline-none ${mobile ? "w-full" : ""}`}
                style={{ borderColor: T.border, color: T.ink, background: T.card, width: mobile ? undefined : 200 }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Xoá tìm kiếm"
                  className="absolute"
                  style={{ right: 7, top: "50%", transform: "translateY(-50%)", color: T.muted }}
                >
                  <X size={12} />
                </button>
              )}
            </div>
            <div className={`inline-flex rounded-full p-0.5 gap-0.5 ${mobile ? "w-full" : ""}`} style={{ background: T.border }}>
              {[
                { key: "all", label: "Tất cả" },
                { key: "user", label: "User" },
                { key: "admin", label: "Admin" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  onClick={() => setRoleFilter(opt.key)}
                  className={`text-xs font-semibold px-2.5 py-1.5 rounded-full whitespace-nowrap ${mobile ? "flex-1" : ""}`}
                  style={{
                    border: "none", cursor: "pointer",
                    background: roleFilter === opt.key ? T.inkSolid : "transparent",
                    color: roleFilter === opt.key ? "#fff" : T.muted,
                  }}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10" style={{ color: T.muted }}>
            <Loader2 size={16} className="animate-spin" /> <span className="text-sm">Đang tải danh sách...</span>
          </div>
        ) : loadErr ? (
          <p className="text-sm py-8 text-center" style={{ color: T.rust }}>Lỗi: {loadErr}</p>
        ) : filteredRows.length === 0 ? (
          <p className="text-sm py-8 text-center" style={{ color: T.muted }}>
            {rows.length === 0 ? "Chưa có tài khoản nào." : "Không có tài khoản nào khớp bộ lọc."}
          </p>
        ) : (
          <div className="space-y-2.5">
            {pagedRows.map((u) => {
              const isSelf = u.id === currentUserId;
              const isAdminRow = u.role === "admin";
              const confirmed = !!u.email_confirmed_at;
              const isBusy = busyId === u.id;
              return (
                <div
                  key={u.id}
                  className="rounded-xl p-3.5 transition-colors"
                  style={{ border: `1px solid ${T.border}`, background: T.card }}
                >
                  <div className={`flex gap-3 ${mobile ? "flex-col" : "items-center justify-between"}`}>
                    <div className="flex items-start gap-3 min-w-0">
                      <UserAvatar email={u.email} />
                      <div className="min-w-0 pt-0.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="text-sm font-semibold truncate" style={{ color: T.ink }}>
                            {u.display_name || u.email}
                          </p>
                          {isSelf && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: T.oliveSoft, color: T.olive }}>
                              Bạn
                            </span>
                          )}
                          {isAdminRow ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: T.rustSoft, color: T.rust }}>
                              <ShieldCheck size={10} /> Admin
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full" style={{ background: T.page, color: T.muted }}>
                              <UserCircle2 size={10} /> User
                            </span>
                          )}
                        </div>
                        {u.display_name && (
                          <p className="text-xs truncate mt-0.5" style={{ color: T.muted }}>{u.email}</p>
                        )}
                        <div className="flex items-center gap-1.5 flex-wrap mt-1.5">
                          <span
                            className="inline-flex items-center gap-1 text-[10.5px] font-medium px-2 py-0.5 rounded-full"
                            style={confirmed ? { background: T.greenSoft, color: T.green } : { background: T.oliveSoft, color: T.olive }}
                          >
                            {confirmed ? <MailCheck size={10} /> : <Mail size={10} />}
                            {confirmed ? "Đã xác nhận email" : "Chưa xác nhận email"}
                          </span>
                        </div>
                        <div className="mt-2 space-y-1.5 pl-2" style={{ borderLeft: `2px solid ${T.border}` }}>
                          <div className={mobile ? "text-[11px]" : "flex items-center gap-1.5 text-[11px]"}>
                            <span className="shrink-0 block" style={{ color: T.muted, minWidth: mobile ? "auto" : 118 }}>Tham gia</span>
                            <span className="ff-mono block" style={{ color: T.ink }}>{fmtDate(u.created_at)}</span>
                          </div>
                          {u.last_sign_in_at && (
                            <div className={mobile ? "text-[11px]" : "flex items-center gap-1.5 text-[11px]"}>
                              <span className="shrink-0 block" style={{ color: T.muted, minWidth: mobile ? "auto" : 118 }}>Đăng nhập gần nhất</span>
                              <span className="ff-mono block" style={{ color: T.ink }}>{fmtDate(u.last_sign_in_at)}</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className={`flex items-center gap-1.5 shrink-0 ${mobile ? "flex-wrap pl-[48px]" : ""}`}>
                      {!confirmed && (
                        <button
                          disabled={isBusy} onClick={() => confirmEmail(u.id)}
                          title="Xác nhận email hộ người dùng"
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40 transition-colors"
                          style={{ borderColor: T.green, color: T.green, background: T.card }}
                        >
                          {isBusy ? <Loader2 size={13} className="animate-spin" /> : <MailCheck size={13} />} Xác nhận email
                        </button>
                      )}
                      {!isSelf && (
                        <button
                          disabled={isBusy} onClick={() => toggleAdmin(u.id, u.role)}
                          title={isAdminRow ? "Thu hồi quyền admin" : "Cấp quyền admin"}
                          className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-40 transition-colors"
                          style={{ borderColor: T.border, color: T.ink, background: T.card }}
                        >
                          {isAdminRow ? <ShieldOff size={14} /> : <ShieldCheck size={14} />}
                        </button>
                      )}
                      {!isSelf && (
                        <button
                          disabled={isBusy} onClick={() => setConfirmDelete({ id: u.id, email: u.email })}
                          title="Xoá tài khoản"
                          className="w-8 h-8 rounded-lg border flex items-center justify-center disabled:opacity-40 transition-colors"
                          style={{ borderColor: T.border, color: T.rust, background: T.card }}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {!loading && !loadErr && filteredRows.length > PAGE_SIZE && (
          <div className={`flex items-center justify-between gap-2 mt-4 pt-3 ${mobile ? "flex-col" : ""}`} style={{ borderTop: `1px solid ${T.border}` }}>
            <p className="text-xs" style={{ color: T.muted }}>
              Trang {pageSafe}/{totalPages} · {filteredRows.length} tài khoản
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={pageSafe <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              >
                Trước
              </button>
              <button
                type="button"
                disabled={pageSafe >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-medium disabled:opacity-40"
                style={{ borderColor: T.border, color: T.ink, background: T.card }}
              >
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      <ConfirmModal
        open={!!confirmDelete}
        title="Xoá tài khoản"
        message={`Xoá vĩnh viễn tài khoản "${confirmDelete?.email}"? Toàn bộ dữ liệu thu chi của tài khoản này sẽ bị xoá theo và không thể khôi phục.`}
        onConfirm={performDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}

// ---------- App ----------
export default function App() {
  const [month, setMonth] = useState(THIS_MONTH);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState({ income: [], expense: [] });
  const [budgets, setBudgets] = useState({});
  const [walletTransfers, setWalletTransfers] = useState([]);
  const [budgetTransfers, setBudgetTransfers] = useState([]);
  // Cài đặt thẻ tín dụng — luôn có giá trị mặc định hợp lý (chốt ngày 16, ân hạn 25 ngày, hạn
  // mức để trống = chưa giới hạn) ngay cả khi người dùng chưa lưu gì vào Supabase lần nào, để
  // thẻ "Thẻ tín dụng" ở Tổng quan không bao giờ hiện trống trơn.
  const [creditCardSettings, setCreditCardSettings] = useState({ limit: null, closingDay: 16, graceDays: 25 });
  // Sổ cái riêng của thẻ tín dụng (fin_credit_card_ledger) — trả nợ / hoàn tiền / điều chỉnh.
  const [creditLedger, setCreditLedger] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState("overview");
  const [viewMode, setViewMode] = useState(() => detectDevice());
  const [hideAmounts, setHideAmounts] = useState(false);

  // ---------- Giao diện Sáng / Tối ----------
  // Lưu ý: KHÔNG dùng React state để vẽ màu (xem object T bên dưới — T.xxx giờ là "var(--stc-xxx)"),
  // mà chỉ dùng state này để gắn/gỡ class "dark" lên thẻ <html>. Trình duyệt tự đổi toàn bộ màu
  // ngay khi class đổi, không cần re-render — đúng cơ chế app "Nhật Ký Giao Dịch" đang dùng.
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) || "light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#181715" : "#C96442");
  }, [theme]);
  const toggleTheme = () => setTheme((p) => (p === "light" ? "dark" : "light"));

  const manualOverride = useRef(false);

  useEffect(() => {
    const onResize = () => { if (!manualOverride.current) setViewMode(detectDevice()); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleViewChange = (v) => { manualOverride.current = true; setViewMode(v); };

  // ---------- Đăng nhập / phiên đăng nhập (24h) ----------
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false); // đã xác định xong có phiên hay không
  const [authScreenMode, setAuthScreenMode] = useState("login"); // ép về "reset" khi có link đặt lại mật khẩu

  // ---- Profile của chính người đang đăng nhập (để biết có phải admin không) ----
  const [myProfile, setMyProfile] = useState(null);
  const isAdmin = myProfile?.role === "admin";
  const fetchMyProfile = useCallback(async (uid) => {
    if (!supabase || !uid) { setMyProfile(null); return; }
    const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).single();
    if (!error) setMyProfile(data);
  }, []);

  // Nếu mốc "đăng nhập lúc" đã lưu quá 24 giờ -> tự đăng xuất, buộc nhập lại thông tin.
  const enforceSessionExpiry = useCallback((sess) => {
    if (!sess) return sess;
    const loginAt = Number(localStorage.getItem(SESSION_LOGIN_AT_KEY) || 0);
    if (!loginAt) {
      // Phiên có sẵn nhưng chưa từng ghi mốc thời gian (VD: vừa bật tính năng này) -> ghi nhận từ bây giờ.
      localStorage.setItem(SESSION_LOGIN_AT_KEY, String(Date.now()));
      return sess;
    }
    if (Date.now() - loginAt > SESSION_MAX_AGE_MS) {
      localStorage.removeItem(SESSION_LOGIN_AT_KEY);
      supabase.auth.signOut();
      return null;
    }
    return sess;
  }, []);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(enforceSessionExpiry(data.session));
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "SIGNED_IN") localStorage.setItem(SESSION_LOGIN_AT_KEY, String(Date.now()));
      if (event === "SIGNED_OUT") localStorage.removeItem(SESSION_LOGIN_AT_KEY);
      if (event === "PASSWORD_RECOVERY") setAuthScreenMode("reset");
      setSession(newSession);
      setAuthReady(true);
    });
    // Kiểm tra định kỳ để tự đăng xuất đúng lúc 24h trôi qua, kể cả khi người dùng cứ để app
    // mở liên tục trên màn hình mà không thao tác gì (không đợi tới lần load trang tiếp theo).
    const interval = setInterval(() => {
      setSession((cur) => (cur ? enforceSessionExpiry(cur) : cur));
    }, 5 * 60 * 1000);
    return () => { mounted = false; listener?.subscription?.unsubscribe?.(); clearInterval(interval); };
  }, [enforceSessionExpiry]);

  const handleLogout = async () => {
    localStorage.removeItem(SESSION_LOGIN_AT_KEY);
    await supabase.auth.signOut();
  };

  // Đọc TOÀN BỘ dữ liệu thật từ Supabase (4 bảng: fin_categories, fin_subcategories,
  // fin_transactions, fin_budgets) và ghép lại thành state dùng cho UI.
  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setLoadError("Chưa cấu hình Supabase: thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY trong biến môi trường.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);

    const [catRes, subRes, txRes, budgetRes, transferRes, budgetTransferRes] = await Promise.all([
      supabase.from("fin_categories").select("*"),
      supabase.from("fin_subcategories").select("*"),
      supabase.from("fin_transactions").select("*").order("date", { ascending: false }),
      supabase.from("fin_budgets").select("*"),
      supabase.from("fin_wallet_transfers").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("fin_budget_transfers").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    const err = catRes.error || subRes.error || txRes.error || budgetRes.error || transferRes.error || budgetTransferRes.error;
    if (err) {
      setLoadError(err.message);
      setLoading(false);
      return;
    }
    setCategories(mapCategoriesFromRows(catRes.data, subRes.data));
    setTransactions((txRes.data || []).map(mapTransactionRow));
    setBudgets(mapBudgetsFromRows(budgetRes.data));
    setWalletTransfers((transferRes.data || []).map(mapWalletTransferRow));
    setBudgetTransfers((budgetTransferRes.data || []).map(mapBudgetTransferRow));
    setLoading(false);

    // Cài đặt thẻ tín dụng: tải RIÊNG, KHÔNG gộp vào khối Promise.all/err ở trên — vì bảng
    // fin_credit_card_settings là bảng MỚI, người dùng cần tự chạy SQL tạo bảng này trước khi
    // dùng được tính năng thẻ tín dụng. Nếu gộp chung, lúc bảng chưa tồn tại (lỗi "relation does
    // not exist") sẽ làm SẬP toàn bộ màn hình chỉ vì tính năng phụ này chưa được thiết lập —
    // thay vào đó, lỗi ở đây chỉ bị bỏ qua lặng lẽ, giữ nguyên giá trị mặc định.
    const settingsRes = await supabase.from("fin_credit_card_settings").select("*").maybeSingle();
    if (!settingsRes.error && settingsRes.data) {
      setCreditCardSettings({
        limit: settingsRes.data.credit_limit == null ? null : Number(settingsRes.data.credit_limit),
        closingDay: settingsRes.data.closing_day,
        graceDays: settingsRes.data.grace_days,
      });
    }

    // Sổ cái thẻ tín dụng: cũng là bảng MỚI (fin_credit_card_ledger) — tải riêng và bỏ qua lỗi
    // lặng lẽ như trên, với cùng lý do (người dùng cần tự chạy SQL tạo bảng trước).
    const ledgerRes = await supabase
      .from("fin_credit_card_ledger")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    if (!ledgerRes.error) {
      setCreditLedger((ledgerRes.data || []).map(mapCreditLedgerRow));
    }
  }, []);

  useEffect(() => {
    if (session) {
      fetchAll();
      fetchMyProfile(session.user.id);
    } else {
      // Đã đăng xuất (hoặc chưa đăng nhập) -> xoá sạch dữ liệu đang giữ trên UI, tránh lộ dữ
      // liệu tài chính của phiên trước cho lần đăng nhập kế tiếp trên cùng thiết bị.
      setTransactions([]); setCategories({ income: [], expense: [] }); setBudgets({});
      setWalletTransfers([]); setBudgetTransfers([]); setLoading(false);
      setMyProfile(null);
      setCreditCardSettings({ limit: null, closingDay: 16, graceDays: 25 });
      setCreditLedger([]);
    }
  }, [session, fetchAll, fetchMyProfile]);

  /* ---------- handlers: mỗi hàm cập nhật UI ngay, rồi đồng bộ với Supabase ---------- */
  // Chuẩn hoá paymentMethod về đúng 1 trong 3 giá trị hợp lệ — phòng khi có giá trị lạ lọt vào.
  const normalizePM = (pm) => (pm === "cash" || pm === "credit" ? pm : "bank");
  // Kiểm tra hạn mức thẻ tín dụng tính theo DƯ NỢ LŨY KẾ THẬT tới hết ngày `date` (xem
  // computeCreditDebt — gồm cả sổ cái trả nợ/hoàn tiền/điều chỉnh, KHÔNG chỉ riêng kỳ sao kê
  // chứa `date` như bản cũ), có thể loại trừ 1 giao dịch theo id (dùng khi sửa, để không tự
  // cộng trùng chính giao dịch đang sửa).
  const creditDebtExcluding = (date, excludeId) => computeCreditDebt(transactions, creditLedger, date, excludeId);
  const addTransaction = async (record) => {
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu khoản ghi."); return; }
    const pm = normalizePM(record.paymentMethod);
    if (record.type === "expense") {
      if (pm === "credit") {
        if (creditCardSettings.limit != null && creditDebtExcluding(record.date, null) + record.amount > creditCardSettings.limit) {
          alert("Thẻ tín dụng không đủ hạn mức khả dụng để ghi khoản chi này.");
          return;
        }
      } else {
        const walletKey = pm; // "cash" hoặc "bank"
        if (record.amount > walletBalances[walletKey]) {
          alert(`${walletKey === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để ghi khoản chi này.`);
          return;
        }
      }
    }
    const { data, error } = await supabase
      .from("fin_transactions")
      .insert({
        type: record.type,
        date: record.date,
        category: record.category,
        subcategory: record.subcategory || null,
        amount: record.amount,
        payment_method: pm,
      })
      .select().single();
    if (error) { setLoadError(error.message); return; }
    setTransactions((prev) => [mapTransactionRow(data), ...prev]);
  };
  const updateTransaction = async (id, record) => {
    const pm = normalizePM(record.paymentMethod);
    const original = transactions.find((t) => t.id === id);
    if (record.type === "expense") {
      if (pm === "credit") {
        if (creditCardSettings.limit != null && creditDebtExcluding(record.date, id) + record.amount > creditCardSettings.limit) {
          alert("Thẻ tín dụng không đủ hạn mức khả dụng để lưu thay đổi này.");
          return;
        }
      } else {
        const walletKey = pm; // "cash" hoặc "bank"
        let available = walletBalances[walletKey];
        if (original && original.type === "expense" && original.paymentMethod === walletKey) {
          available += original.amount;
        }
        if (record.amount > available) {
          alert(`${walletKey === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để lưu thay đổi này.`);
          return;
        }
      }
    }
    setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...record } : t)));
    if (!supabase) return;
    const { error } = await supabase
      .from("fin_transactions")
      .update({
        type: record.type,
        date: record.date,
        category: record.category,
        subcategory: record.subcategory || null,
        amount: record.amount,
        payment_method: pm,
      })
      .eq("id", id);
    if (error) setLoadError(error.message);
  };
  const deleteTransaction = async (id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_transactions").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  // Chuyển đổi qua lại giữa tiền mặt và tài khoản ngân hàng (VD: rút tiền mặt từ ATM,
  // hoặc nộp tiền mặt vào tài khoản). Không làm thay đổi TỔNG số dư — chỉ tái phân bổ
  // giữa 2 "ví", nên không cần ghi thêm 1 khoản thu/chi nào cả.
  const addWalletTransfer = async ({ direction, amount, note }) => {
    if (!amount || amount <= 0) return;
    // Chặn chuyển đổi vượt quá số dư thực có của ví nguồn (không để ví nào bị âm).
    const sourceBalance = direction === "bank_to_cash" ? walletBalances.bank : walletBalances.cash;
    if (amount > sourceBalance) {
      alert("Ví nguồn không đủ tiền để thực hiện chuyển đổi này.");
      return;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu lượt chuyển đổi."); return; }
    const payload = { date: todayISO(), direction, amount, note: note || null };
    const { data, error } = await supabase.from("fin_wallet_transfers").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setWalletTransfers((prev) => [mapWalletTransferRow(data), ...prev]);
  };
  const deleteWalletTransfer = async (id) => {
    setWalletTransfers((prev) => prev.filter((w) => w.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_wallet_transfers").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  const addCategory = async (type, name) => {
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể thêm danh mục."); return; }
    const position = categories[type].length;
    const { data, error } = await supabase.from("fin_categories").insert({ type, name, position }).select().single();
    if (error) { setLoadError(error.message); return; }
    setCategories((prev) => ({ ...prev, [type]: [...prev[type], { id: data.id, name: data.name, subs: [] }] }));
  };
  const addIncomeCategory = (name) => addCategory("income", name);
  const addExpenseCategory = (name) => addCategory("expense", name);

  const addSubcategory = async (type, categoryName, subName) => {
    const cat = categories[type].find((c) => c.name === categoryName);
    if (!cat) return;
    setCategories((prev) => ({
      ...prev,
      [type]: prev[type].map((c) => (c.name === categoryName ? { ...c, subs: [...c.subs, subName] } : c)),
    }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_subcategories").insert({ category_id: cat.id, name: subName, position: cat.subs.length });
    if (error) setLoadError(error.message);
  };

  // Xoá hẳn 1 danh mục (kéo theo mọi "chi tiết" con của nó, nhờ ràng buộc "on delete cascade"
  // trong schema.sql) — chỉ xoá khỏi danh sách để chọn, KHÔNG đụng tới các khoản thu/chi đã
  // ghi trước đó (fin_transactions lưu tên bằng text, không phải khoá ngoại tới fin_categories).
  const deleteCategory = async (type, name) => {
    const cat = categories[type].find((c) => c.name === name);
    if (!cat) return;
    setCategories((prev) => ({ ...prev, [type]: prev[type].filter((c) => c.name !== name) }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_categories").delete().eq("id", cat.id);
    if (error) setLoadError(error.message);
  };

  // Xoá 1 "chi tiết" (subcategory) con trong 1 danh mục — cũng không đụng tới các khoản
  // thu/chi đã ghi trước đó.
  const deleteSubcategory = async (type, categoryName, subName) => {
    const cat = categories[type].find((c) => c.name === categoryName);
    if (!cat) return;
    setCategories((prev) => ({
      ...prev,
      [type]: prev[type].map((c) => (c.name === categoryName ? { ...c, subs: c.subs.filter((s) => s !== subName) } : c)),
    }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_subcategories").delete().eq("category_id", cat.id).eq("name", subName);
    if (error) setLoadError(error.message);
  };

  // Cập nhật cài đặt thẻ tín dụng (hạn mức / ngày chốt sao kê / số ngày ân hạn) — đúng 1
  // dòng/người dùng, nên chỉ cần upsert theo khoá "user_id" (xem bảng fin_credit_card_settings).
  const upsertCreditCardSettings = async ({ limit, closingDay, graceDays }) => {
    setCreditCardSettings({ limit, closingDay, graceDays });
    if (!supabase) return;
    const { error } = await supabase
      .from("fin_credit_card_settings")
      .upsert({ credit_limit: limit, closing_day: closingDay, grace_days: graceDays }, { onConflict: "user_id" });
    if (error) setLoadError(error.message);
  };

  // Thêm 1 bản ghi vào SỔ CÁI thẻ tín dụng: "payment" (trả nợ, rút tiền thật từ cash/bank),
  // "cashback" (hoàn tiền, không đụng ví) hoặc "adjustment" (điều chỉnh tay, số tiền có dấu).
  // Đây KHÔNG phải là fin_transactions nên không tính vào bất kỳ ngân sách/danh mục nào — chỉ
  // ảnh hưởng tới dư nợ thẻ (xem computeCreditDebt) và, riêng với "payment", tới walletBalances.
  const addCreditLedgerEntry = async ({ type, date, amount, wallet, note }) => {
    if (!amount) return;
    if (type === "payment") {
      const sourceBalance = wallet === "cash" ? walletBalances.cash : walletBalances.bank;
      if (amount > sourceBalance) {
        alert(`${wallet === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để trả nợ thẻ tín dụng số tiền này.`);
        return;
      }
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return; }
    const payload = { type, date, amount, wallet: type === "payment" ? wallet : null, note: note || null };
    const { data, error } = await supabase.from("fin_credit_card_ledger").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setCreditLedger((prev) => [mapCreditLedgerRow(data), ...prev]);
  };

  // ---------- THANH TOÁN thẻ tín dụng theo TỪNG GIAO DỊCH (panel "Chức năng thẻ") ----------
  // Người dùng chọn 1 hoặc nhiều khoản quẹt thẻ chưa trả hết rồi trả TOÀN BỘ hoặc MỘT PHẦN bằng
  // chuyển khoản. Mọi con số (tổng, tiền hoàn được trừ, số phải chuyển) lấy từ planCreditPayment —
  // cùng hàm màn hình dùng để hiển thị. Gồm 2 bước:
  //   1) Ghi 1 bản ghi "payment" vào sổ cái (wallet="bank") bằng SỐ TIỀN THẬT PHẢI CHUYỂN (tổng các
  //      khoản đã chọn TRỪ tiền hoàn khả dụng) — rút tiền thật khỏi tài khoản ngân hàng vào đúng ngày
  //      thanh toán. Ghi chú đính kèm id + SỐ TIỀN đã trả cho từng giao dịch để xoá/sửa bản ghi thì
  //      hoàn tác đúng số đã trả, kể cả khi chỉ trả một phần.
  //   2) Cộng dồn credit_paid_amount cho từng giao dịch theo đúng số tiền đã trả lần này. Giao dịch
  //      chỉ được coi là "đã thanh toán" (đổi nhãn sang Chuyển khoản, loại khỏi "cần thanh toán") khi
  //      credit_paid_amount >= amount — tức trả hết. Trả một phần thì vẫn còn nằm trong danh sách cần
  //      thanh toán với số tiền còn thiếu. KHÔNG đổi paymentMethod gốc nên tiền chỉ bị trừ đúng 1 lần
  //      (ở bước 1), không lùi về ngày giao dịch gốc.
  // Trả về true nếu thành công. Yêu cầu cột "credit_paid_amount" (numeric) trên fin_transactions.
  const payCreditTransactions = async ({ txAmounts, date, note }) => {
    const today = todayISO();
    const plan = planCreditPayment({
      transactions, ledger: creditLedger, settings: creditCardSettings, today, txAmounts,
      excludeEntryId: null, bankBalance: walletBalances.bank,
    });
    if (!plan.status || plan.selected.length === 0) return false;
    if (plan.transfer > plan.bankAvailable) {
      alert("Tài khoản ngân hàng không đủ số dư để thanh toán các giao dịch đã chọn.");
      return false;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const payload = {
      type: "payment", date: date || today, amount: plan.transfer, wallet: "bank",
      note: buildCreditPaymentNote(plan.selected, note, plan.refundUsed),
    };
    const { data: ledgerRow, error: ledgerErr } = await supabase.from("fin_credit_card_ledger").insert(payload).select().single();
    if (ledgerErr) { setLoadError(ledgerErr.message); return false; }
    setCreditLedger((prev) => [mapCreditLedgerRow(ledgerRow), ...prev]);

    // Mỗi giao dịch có thể nhận một số tiền trả khác nhau trong cùng 1 lần thanh toán này, nên phải
    // cập nhật credit_paid_amount riêng cho từng dòng (không thể gộp .update().in(...) như trước).
    const updates = plan.selected.map((t) => ({
      id: t.id,
      newAmount: (t.creditPaidAmount || 0) + t.payAmount,
    }));
    const results = await Promise.all(
      updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
    );
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) {
      // Bản ghi "payment" ở trên đã lưu thành công (dư nợ đã giảm) — lỗi ở đây chỉ ảnh hưởng tới
      // việc đổi NHÃN hiển thị, nên báo riêng, không rollback bước 1.
      setLoadError(`Đã ghi nhận thanh toán, nhưng chưa đổi được trạng thái hiển thị ở Nhật ký giao dịch: ${firstErr.message}`);
    } else {
      const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
      setTransactions((prev) => prev.map((t) => {
        if (!byId.has(String(t.id))) return t;
        const newAmount = byId.get(String(t.id));
        return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
      }));
    }
    return true;
  };

  // SỬA 1 bản ghi thanh toán (đổi ngày / ghi chú / các giao dịch & số tiền được trả). Số tiền chuyển
  // khoản và tiền hoàn được trừ được TÍNH LẠI từ đầu như thể bản ghi cũ chưa tồn tại (excludeEntryId),
  // rồi ghi lại ĐÚNG SỐ credit_paid_amount cuối cùng (= phần các bản ghi khác đã trả + phần bản ghi
  // này trả sau khi sửa) cho mọi giao dịch từng liên quan tới bản ghi cũ hoặc bản ghi mới.
  const updateCreditPayment = async ({ entryId, txAmounts, date, note }) => {
    const entry = creditLedger.find((e) => e.id === entryId);
    if (!entry || entry.type !== "payment") return false;
    const today = todayISO();
    const plan = planCreditPayment({
      transactions, ledger: creditLedger, settings: creditCardSettings, today, txAmounts,
      excludeEntryId: entryId, bankBalance: walletBalances.bank,
    });
    if (!plan.status || plan.selected.length === 0) return false;
    if (plan.transfer > plan.bankAvailable) {
      alert("Tài khoản ngân hàng không đủ số dư để cập nhật thanh toán này.");
      return false;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const patch = {
      date: date || entry.date, amount: plan.transfer,
      note: buildCreditPaymentNote(plan.selected, note, plan.refundUsed),
    };
    const { data: row, error } = await supabase.from("fin_credit_card_ledger").update(patch).eq("id", entryId).select().single();
    if (error) { setLoadError(error.message); return false; }
    setCreditLedger((prev) => prev.map((e) => (e.id === entryId ? mapCreditLedgerRow(row) : e)));

    // plan.selected đã được tính trên "baseline" (= trạng thái như thể bản ghi cũ chưa tồn tại), nên
    // baseline của mỗi giao dịch = t.creditPaidAmount (đã loại phần đóng góp cũ của entry này, do
    // planCreditPayment/excludeEntryId xử lý) và số cuối = baseline + payAmount mới.
    const newSelById = new Map(plan.selected.map((t) => [String(t.id), (t.creditPaidAmount || 0) + t.payAmount]));
    // Những giao dịch bản ghi cũ từng ảnh hưởng nhưng không còn trong lựa chọn mới: trả về baseline
    // (không còn phần đóng góp nào từ bản ghi này) — tức là bỏ hẳn phần tiền trả cho giao dịch đó.
    const oldSet = new Set(plan.oldAmounts.map((e) => String(e.id)));
    const toRevert = transactions.filter((t) => oldSet.has(String(t.id)) && !newSelById.has(String(t.id)));
    const oldById = new Map(plan.oldAmounts.map((e) => [String(e.id), e.amount]));
    const revertFinal = new Map(toRevert.map((t) => {
      const raw = oldById.get(String(t.id));
      const contributed = raw == null ? t.amount : raw;
      return [String(t.id), Math.max(0, (t.creditPaidAmount || 0) - contributed)];
    }));

    const updates = [
      ...Array.from(newSelById.entries()).map(([id, newAmount]) => ({ id, newAmount })),
      ...Array.from(revertFinal.entries()).map(([id, newAmount]) => ({ id, newAmount })),
    ];
    let flagErr = null;
    if (updates.length > 0) {
      const results = await Promise.all(
        updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
      );
      flagErr = results.find((r) => r.error)?.error || null;
    }
    if (flagErr) {
      setLoadError(`Đã cập nhật bản ghi thanh toán, nhưng chưa đổi được trạng thái hiển thị ở Nhật ký giao dịch: ${flagErr.message}`);
    } else {
      const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
      setTransactions((prev) => prev.map((t) => {
        if (!byId.has(String(t.id))) return t;
        const newAmount = byId.get(String(t.id));
        return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
      }));
    }
    return true;
  };

  // SỬA 1 bản ghi hoàn tiền (đổi ngày / số tiền / ghi chú). Ngày hoàn tiền quyết định nó thuộc kỳ
  // sao kê nào nên cũng quyết định lúc nào nó được trừ vào dư nợ cuối kỳ (xem getCreditCardStatus).
  const updateCreditLedgerEntry = async (id, { date, amount, note }) => {
    const entry = creditLedger.find((e) => e.id === id);
    if (!entry || entry.type !== "cashback" || !amount || !date) return false;
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const { data: row, error } = await supabase
      .from("fin_credit_card_ledger")
      .update({ date, amount, note: note || null })
      .eq("id", id)
      .select()
      .single();
    if (error) { setLoadError(error.message); return false; }
    setCreditLedger((prev) => prev.map((e) => (e.id === id ? mapCreditLedgerRow(row) : e)));
    return true;
  };

  // Xoá 1 bản ghi sổ cái. Nếu là bản ghi THANH TOÁN theo giao dịch (có ⟦id:số tiền…⟧ trong ghi
  // chú) thì phải HOÀN LẠI ĐÚNG số tiền bản ghi này đã trả cho từng giao dịch — không reset thẳng
  // về 0, vì giao dịch đó có thể đã/đang được trả thêm một phần từ (các) bản ghi KHÁC nữa.
  const deleteCreditLedgerEntry = async (id) => {
    const entry = creditLedger.find((e) => e.id === id);
    const paidAmounts = entry && entry.type === "payment" ? parseCreditPaymentNote(entry.note).txAmounts : [];
    setCreditLedger((prev) => prev.filter((e) => e.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_credit_card_ledger").delete().eq("id", id);
    if (error) { setLoadError(error.message); return; }
    if (paidAmounts.length > 0) {
      const updates = paidAmounts.map(({ id: txId, amount: raw }) => {
        const tx = transactions.find((t) => String(t.id) === String(txId));
        const contributed = raw == null ? (tx ? tx.amount : 0) : raw;
        const newAmount = Math.max(0, (tx ? tx.creditPaidAmount || 0 : 0) - contributed);
        return { id: txId, newAmount };
      });
      const results = await Promise.all(
        updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) {
        setLoadError(`Đã xoá bản ghi thanh toán, nhưng chưa trả được trạng thái các giao dịch về "chưa thanh toán": ${firstErr.message}`);
      } else {
        const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
        setTransactions((prev) => prev.map((t) => {
          if (!byId.has(String(t.id))) return t;
          const newAmount = byId.get(String(t.id));
          return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
        }));
      }
    }
  };

  const upsertBudget = async (budgetMonth, category, amount) => {
    setBudgets((prev) => {
      const cur = prev[budgetMonth] || { total: null, categories: {} };
      return { ...prev, [budgetMonth]: { ...cur, categories: { ...cur.categories, [category]: amount } } };
    });
    if (!supabase) return;
    const { error } = await supabase.from("fin_budgets").upsert({ month: budgetMonth, category, amount }, { onConflict: "user_id,month,category" });
    if (error) setLoadError(error.message);
  };
  const deleteBudget = async (budgetMonth, category) => {
    setBudgets((prev) => {
      const cur = prev[budgetMonth] || { total: null, categories: {} };
      const nextCats = { ...cur.categories };
      delete nextCats[category];
      return { ...prev, [budgetMonth]: { ...cur, categories: nextCats } };
    });
    if (!supabase) return;
    const { error } = await supabase.from("fin_budgets").delete().eq("month", budgetMonth).eq("category", category);
    if (error) setLoadError(error.message);
  };

  // Chuyển ngân sách qua lại giữa 2 danh mục trong CÙNG một tháng (VD: dời phần hạn mức còn
  // dư của "Mua sắm" sang "Di chuyển") — cập nhật cả 2 dòng ngân sách, đồng thời ghi lại 1
  // dòng lịch sử vào fin_budget_transfers để hiển thị ở "Lịch sử chuyển ngân sách".
  const transferBudget = async (budgetMonth, fromCategory, toCategory, amount) => {
    if (!amount || amount <= 0) return;
    const cur = budgets[budgetMonth] || { total: null, categories: {} };
    const newFromBudget = (cur.categories[fromCategory] || 0) - amount;
    const newToBudget = (cur.categories[toCategory] || 0) + amount;
    await upsertBudget(budgetMonth, fromCategory, newFromBudget);
    await upsertBudget(budgetMonth, toCategory, newToBudget);
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu lịch sử chuyển ngân sách."); return; }
    const payload = { month: budgetMonth, date: todayISO(), from_category: fromCategory, to_category: toCategory, amount };
    const { data, error } = await supabase.from("fin_budget_transfers").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setBudgetTransfers((prev) => [mapBudgetTransferRow(data), ...prev]);
  };

  // Xoá 1 dòng lịch sử chuyển ngân sách = HOÀN TÁC lượt chuyển đó: cộng lại đúng số tiền cho
  // danh mục nguồn, trừ lại cho danh mục đích. Nếu danh mục đích đã bị giảm xuống dưới số này
  // (do có chỉnh sửa khác sau đó), chặn ở 0 để không vi phạm ràng buộc "amount >= 0".
  const deleteBudgetTransferRecord = async (id) => {
    const record = budgetTransfers.find((t) => t.id === id);
    setBudgetTransfers((prev) => prev.filter((t) => t.id !== id));
    if (record) {
      const cur = budgets[record.month] || { total: null, categories: {} };
      const restoredFrom = (cur.categories[record.from] || 0) + record.amount;
      const restoredTo = Math.max((cur.categories[record.to] || 0) - record.amount, 0);
      await upsertBudget(record.month, record.from, restoredFrom);
      await upsertBudget(record.month, record.to, restoredTo);
    }
    if (!supabase) return;
    const { error } = await supabase.from("fin_budget_transfers").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  const tabs = [
    { id: "overview", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutGrid },
    { id: "flow", label: "Trực quan dòng tiền", shortLabel: "Dòng tiền", icon: GitBranch },
    { id: "entry", label: "Ghi chép thu chi", shortLabel: "Ghi chép", icon: NotebookPen },
    { id: "budget", label: "Lập ngân sách", shortLabel: "Ngân sách", icon: Target },
    { id: "credit", label: "Thẻ tín dụng", shortLabel: "Thẻ TD", icon: CreditCard },
    ...(isAdmin ? [{ id: "users", label: "Người dùng", shortLabel: "Người dùng", icon: Users }] : []),
  ];
  const currentTabLabel = tabs.find((t) => t.id === tab)?.label;
  const txCountThisMonth = transactions.filter((t) => t.date.startsWith(month)).length;

  // Số dư tiền mặt / tài khoản ngân hàng — tính LŨY KẾ từ trước tới nay (không giới hạn
  // theo tháng đang lọc), vì đây là số dư thực tế đang có trong ví/tài khoản, giống hệt
  // cách một cuốn sổ quỹ thật hoạt động. Tổng 2 số này luôn khớp đúng bằng tổng số dư
  // (tổng thu - tổng chi) tính từ trước đến nay — các lượt "chuyển đổi" chỉ tái phân bổ
  // giữa 2 ví, không làm thay đổi tổng số dư.
  // LƯU Ý: giao dịch "paymentMethod === credit" (thẻ tín dụng) KHÔNG được tính vào đây — quẹt
  // thẻ tín dụng không rút tiền thật ra khỏi tiền mặt/tài khoản ngay lúc đó (không có cơ chế
  // "thanh toán thẻ" trong app này, người dùng tự trả tiền thật cho ngân hàng ở NGOÀI app), nên
  // phải cộng dồn cash/bank TƯỜNG MINH theo đúng paymentMethod của từng giao dịch (không còn
  // dùng mẹo "bank = total - cash" như trước, vì "total" giờ sẽ lẫn cả chi tiêu bằng thẻ).
  const walletBalances = useMemo(() => {
    let cash = 0;
    let bank = 0;
    transactions.forEach((t) => {
      if (t.paymentMethod === "credit") return; // thẻ tín dụng: xem getCreditCardStatus riêng
      const signed = t.type === "income" ? t.amount : -t.amount;
      if (t.paymentMethod === "cash") cash += signed; else bank += signed;
    });
    walletTransfers.forEach((w) => {
      if (w.direction === "cash_to_bank") { cash -= w.amount; bank += w.amount; }
      else { cash += w.amount; bank -= w.amount; }
    });
    // Trả nợ thẻ tín dụng (sổ cái fin_credit_card_ledger, type="payment") rút tiền THẬT ra khỏi
    // ví cash/bank — giống hệt một khoản chi, NHƯNG không phải là fin_transactions nên không
    // đụng tới ngân sách (xem khối comment "THẺ TÍN DỤNG" ở computeCreditDebt/getCreditCardStatus).
    creditLedger.forEach((e) => {
      if (e.type !== "payment") return;
      if (e.wallet === "cash") cash -= e.amount; else bank -= e.amount;
    });
    return { cash, bank, total: cash + bank };
  }, [transactions, walletTransfers, creditLedger]);

  // "Chưa phân bổ" LŨY KẾ (kiểu YNAB) tính tới hết tháng đang xem — dùng chung cho cả 3 tab
  // (Tổng quan, Trực quan dòng tiền, Lập ngân sách) để 3 nơi luôn khớp nhau tuyệt đối.
  // Xem giải thích công thức đầy đủ ở hàm computeCumulativeUnallocated phía đầu file.
  const cumulativeUnallocated = useMemo(
    () => computeCumulativeUnallocated(transactions, budgets, month, creditLedger),
    [transactions, budgets, month, creditLedger]
  );

  // Số dư còn lại từ CUỐI THÁNG TRƯỚC (carry-over) — dùng để cộng hiển thị vào "Tổng thu nhập
  // tháng" (KPI + tab Trực quan dòng tiền), cho thấy đúng tổng "nguồn tiền" đang sẵn có tính
  // đến hiện tại. Đây CHỈ LÀ CON SỐ HIỂN THỊ, suy ra từ các giao dịch đã có — hoàn toàn không
  // ghi thêm giao dịch nào và không làm thay đổi walletBalances/số dư ví thật.
  const carryOverBalance = useMemo(
    () => computeCumulativeBalanceUpTo(transactions, monthEnd(prevMonthOf(month))),
    [transactions, month]
  );

  // ---- Chặn toàn bộ nội dung tài chính lại phía sau màn hình đăng nhập ----
  // Chỉ khi có "session" (đã đăng nhập hợp lệ, còn hạn trong 24h) thì mới render dữ liệu — nhờ
  // vậy dữ liệu KHÔNG được yêu cầu / KHÔNG hiển thị nếu chưa đăng nhập, kể cả trong 1 nhịp render.
  if (!authReady) {
    return (
      <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <FontImport />
        <Loader2 size={22} className="animate-spin" style={{ color: T.muted }} />
      </div>
    );
  }
  if (!session) {
    return <AuthScreen initialMode={authScreenMode} />;
  }

  const statusBanner =
    loading || loadError ? (
      <div
        className="ff-sans"
        style={{
          padding: "8px 12px", borderRadius: 8, marginBottom: 14, fontSize: 12, fontWeight: 600,
          background: loadError ? T.rustSoft : T.greenSoft, color: loadError ? T.rust : T.green,
        }}
      >
        {loadError ? `Lỗi kết nối Supabase: ${loadError}` : "Đang tải dữ liệu từ Supabase..."}
      </div>
    ) : null;

  const content = (
    <>
      {statusBanner}
      {/* Giữ cả 4 tab luôn được mount sẵn, chỉ ẩn/hiện bằng CSS (display) thay vì mount/unmount
          mỗi lần chuyển tab. Trước đây mount/unmount liên tục khiến ResizeObserver đo chiều cao
          ở tab "Tổng quan" bị khởi tạo lại từ đầu mỗi lần quay lại tab đó, có lúc lỡ nhịp đo và
          hiện bảng xếp hạng dài tràn lan cho tới khi tải lại cả trang mới hết. */}
      <div style={{ display: tab === "overview" ? "block" : "none" }}>
        <OverviewTab transactions={transactions} month={month} budgets={budgets} categories={categories} hideAmounts={hideAmounts} viewMode={viewMode === "app" ? "app" : "web"} walletBalances={walletBalances} isActive={tab === "overview"} cumulativeUnallocated={cumulativeUnallocated} carryOverBalance={carryOverBalance} theme={theme} creditCardSettings={creditCardSettings} creditLedger={creditLedger} />
      </div>
      <div style={{ display: tab === "flow" ? "block" : "none" }}>
        <CashFlowTab transactions={transactions} month={month} budgets={budgets} viewMode={viewMode === "app" ? "app" : "web"} hideAmounts={hideAmounts} cumulativeUnallocated={cumulativeUnallocated} carryOverBalance={carryOverBalance} />
      </div>
      <div style={{ display: tab === "budget" ? "block" : "none" }}>
        <BudgetTab
          budgets={budgets} month={month} categories={categories} transactions={transactions} hideAmounts={hideAmounts}
          viewMode={viewMode === "app" ? "app" : "web"}
          onAddExpenseCategory={addExpenseCategory} onUpsertBudget={upsertBudget} onDeleteBudget={deleteBudget}
          onDeleteCategory={deleteCategory}
          cumulativeUnallocated={cumulativeUnallocated}
          budgetTransfers={budgetTransfers}
          onTransferBudget={transferBudget}
          onDeleteBudgetTransfer={deleteBudgetTransferRecord}
        />
      </div>
      <div style={{ display: tab === "entry" ? "block" : "none" }}>
        <EntryTab
          transactions={transactions} month={month} categories={categories} budgets={budgets}
          viewMode={viewMode === "app" ? "app" : "web"} hideAmounts={hideAmounts}
          onAddTransaction={addTransaction} onUpdateTransaction={updateTransaction} onDeleteTransaction={deleteTransaction}
          onAddIncomeCategory={addIncomeCategory} onAddSubcategory={addSubcategory}
          onDeleteCategory={deleteCategory} onDeleteSubcategory={deleteSubcategory}
          walletBalances={walletBalances} walletTransfers={walletTransfers}
          onAddWalletTransfer={addWalletTransfer} onDeleteWalletTransfer={deleteWalletTransfer}
          creditCardSettings={creditCardSettings} creditLedger={creditLedger}
        />
      </div>
      <div style={{ display: tab === "credit" ? "block" : "none" }}>
        <CreditCardTab
          transactions={transactions}
          creditCardSettings={creditCardSettings}
          onUpsertCreditCardSettings={upsertCreditCardSettings}
          creditLedger={creditLedger}
          onAddCreditLedgerEntry={addCreditLedgerEntry}
          onDeleteCreditLedgerEntry={deleteCreditLedgerEntry}
          onPayCreditTransactions={payCreditTransactions}
          onUpdateCreditPayment={updateCreditPayment}
          onUpdateCreditLedgerEntry={updateCreditLedgerEntry}
          walletBalances={walletBalances}
          hideAmounts={hideAmounts}
          month={month}
          viewMode={viewMode === "app" ? "app" : "web"}
        />
      </div>
      {isAdmin && (
        <div style={{ display: tab === "users" ? "block" : "none" }}>
          <UsersTab currentUserId={session.user.id} viewMode={viewMode === "app" ? "app" : "web"} />
        </div>
      )}
    </>
  );

  // ---------- Khung mobile ----------
  // Trên điện thoại thật (kể cả PWA standalone lẫn tab Safari), hiển thị TRÀN MÀN HÌNH,
  // không còn khung/viền/bóng đổ giả lập điện thoại — vì bản thân màn hình đã là điện thoại rồi.
  // Khung mockup (viền đen bo tròn) chỉ giữ lại khi xem thử "App" trên trình duyệt máy tính, cho dễ hình dung.
  if (viewMode !== "web") {
    const realDevice = isRealMobileDevice();

    const header = (
      <div style={{ padding: realDevice ? "calc(env(safe-area-inset-top, 0px) + 12px) 16px 10px" : "16px 16px 10px" }}>
        <div className="flex items-center justify-between">
          <div>
            <div className="ff-serif" style={{ fontWeight: 700, fontSize: 17, color: T.ink }}>Sổ Tài Chính</div>
          </div>
          <div className="flex items-center gap-1.5">
            {IS_DEV && <IconViewToggle value={viewMode} onChange={handleViewChange} />}
            <button
              type="button" onClick={toggleTheme} aria-label={theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối"}
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: T.card, border: `1px solid ${T.border}`, color: T.sage }}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button" onClick={handleLogout} aria-label="Đăng xuất"
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: T.card, border: `1px solid ${T.border}`, color: T.rust }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
        <Greeting session={session} className="text-xs block mt-1.5" style={{ color: T.muted }} />
        <div className="flex items-center justify-between mt-3 gap-2">
          <MonthPicker value={month} onChange={setMonth} className="text-xs px-2 py-1" />
          <div className="flex items-center gap-2">
            {tab !== "overview" && (
              <span className="ff-mono" style={{ fontSize: 11, color: T.muted }}>{txCountThisMonth} khoản</span>
            )}
            <AmountVisibilityToggle hidden={hideAmounts} onChange={setHideAmounts} />
          </div>
        </div>
      </div>
    );

    const bottomNav = (
      <div style={{ display: "flex", borderTop: `1px solid ${T.border}`, background: T.card, padding: realDevice ? "8px 6px calc(env(safe-area-inset-bottom, 0px) + 8px)" : "8px 6px", gap: 4 }}>
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1, border: "none", background: "transparent", cursor: "pointer",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 0",
                color: active ? T.sage : T.muted,
              }}
            >
              <Icon size={18} strokeWidth={2.3} />
              <span className="ff-sans" style={{ fontSize: 10, fontWeight: 600 }}>{t.shortLabel || t.label}</span>
            </button>
          );
        })}
      </div>
    );

    if (realDevice) {
      return (
        <div className="ff-sans" style={{ position: "fixed", inset: 0, background: T.page, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <FontImport />
          {header}
          <div style={{ flex: 1, overflowY: "auto", padding: "6px 16px 16px" }}>{content}</div>
          {bottomNav}
        </div>
      );
    }

    // ---- Preview trên desktop: giữ khung bezel điện thoại giả lập, giống hệt app "Việc Của Tôi" ----
    return (
      <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", justifyContent: "center", padding: "24px 12px" }}>
        <FontImport />
        <div
          style={{
            width: 380, maxWidth: "100%", background: T.page, borderRadius: 34,
            border: `8px solid ${T.ink}`, boxShadow: "0 12px 34px rgba(32,38,31,0.22)",
            overflow: "hidden", display: "flex", flexDirection: "column",
          }}
        >
          {header}
          <div style={{ height: 560, overflowY: "auto", padding: "6px 16px 16px" }}>{content}</div>
          {bottomNav}
        </div>
      </div>
    );
  }

  // ---------- Khung web: sidebar CỐ ĐỊNH (fixed) full-bleed bên trái, đúng cấu trúc app "Nhật Ký
  // Giao Dịch" — nội dung bên trong vẫn gói trong khối giữa trang (maxWidth 1280) để giữ cảm giác
  // "dashboard gọn gàng" như trước, chỉ riêng khung sidebar/viền ngoài là tràn hết chiều ngang.
  // "paddingLeft" chừa đúng bề rộng sidebar hiện tại qua CSS var --stc-sidebar-w (Sidebar tự set
  // biến này — xem comment trong hàm Sidebar), nên không cần nâng state sidebarCollapsed lên đây.
  return (
    <div className="ff-sans" style={{ minHeight: "100dvh", background: T.page }}>
      <FontImport />
      <Sidebar
        tab={tab} setTab={setTab} tabs={tabs} txCountThisMonth={txCountThisMonth}
        month={month} setMonth={setMonth} viewMode={viewMode} onViewChange={handleViewChange}
        hideAmounts={hideAmounts} onHideAmountsChange={setHideAmounts}
        theme={theme} onToggleTheme={toggleTheme}
      />
      <div style={{ paddingLeft: "var(--stc-sidebar-w)", transition: "padding-left 160ms ease" }}>
        <main style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 20px" }}>
          <div className="flex items-center justify-between flex-wrap gap-3" style={{ margin: "4px 0 18px" }}>
            <h2 className="ff-serif" style={{ fontWeight: 600, fontSize: 24, color: T.ink, margin: 0 }}>{currentTabLabel}</h2>
            <div className="flex items-center gap-3">
              <Greeting session={session} className="text-sm" style={{ color: T.muted }} />
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{ borderColor: T.border, color: T.rust, background: T.card }}
              >
                <LogOut size={13} /> Đăng xuất
              </button>
            </div>
          </div>
          {content}
        </main>
      </div>
    </div>
  );
}