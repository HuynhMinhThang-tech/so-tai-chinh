import { monthEnd } from "./date.js";

// Số dư LŨY KẾ (tổng thu - tổng chi, cộng dồn MỌI giao dịch từ trước tới nay) tính đến hết một
// ngày cắt (cutoffDate, dạng "YYYY-MM-DD") cho trước. Dùng để lấy "số dư cuối tháng trước" — tức
// là số tiền còn lại ("carry-over") sẽ được mang sang tháng sau, mà KHÔNG ghi thành một giao dịch
// thật nào cả (chỉ là con số suy ra từ các giao dịch đã có).
// LƯU Ý: bỏ qua giao dịch paymentMethod==="credit" — thẻ tín dụng là TIỀN VAY (nợ), không phải
// tiền thật đã rời ví/tài khoản, nên không được tính vào số dư tiền thật này (khớp với
// walletBalances, vốn cũng loại trừ y hệt). Việc này đảm bảo "cơ chế cũ" (thu/chi tiền thật)
// vận hành đúng như khi CHƯA CÓ thẻ tín dụng — thẻ tín dụng có vũ trụ tính toán riêng ở tab
// "Thẻ tín dụng" (xem getCreditCardStatus/computeCreditDebt), không trộn lẫn vào đây.
export function computeCumulativeBalanceUpTo(transactions, cutoffDate) {
  return transactions.reduce((sum, t) => {
    if (t.date > cutoffDate) return sum;
    if (t.paymentMethod === "credit") return sum;
    return sum + (t.type === "income" ? t.amount : -t.amount);
  }, 0);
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
export function budgetAmountOf(t) {
  if (t.type !== "expense") return t.amount;
  if (t.paymentMethod !== "credit") return t.amount;
  return Math.min(t.creditPaidAmount || 0, t.amount);
}

// Tiền hoàn đã được cấn trừ khi thanh toán thẻ: ngân sách ghi "Đã chi" đủ số quẹt, nhưng tiền thật
// chuyển đi ít hơn đúng phần này. Phần đó vẫn nằm trong tài khoản nên trả về "Chưa phân bổ" (không
// vào danh mục nào). Đọc từ ghi chú "(trừ hoàn tiền X đ)" do buildCreditPaymentNote tạo ra.
export function refundUsedUpTo(ledger, cutoffDate) {
  return (ledger || []).reduce((sum, e) => {
    if (e.type !== "payment" || e.date > cutoffDate) return sum;
    const m = (e.note || "").match(/\(trừ hoàn tiền ([\d.,\s]+)đ\)/);
    return m ? sum + Number(m[1].replace(/\D/g, "")) : sum;
  }, 0);
}

export function computeCumulativeUnallocated(transactions, budgets, month, ledger) {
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
