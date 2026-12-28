import { localISODate, nextMonthOf, prevMonthOf } from "./date.js";
import { fmt } from "./format.js";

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
export function creditClosingDateOf(ym, closingDay) {
  const [y, m] = ym.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  return localISODate(new Date(y, m - 1, Math.min(closingDay, daysInMonth)));
}

// Kỳ sao kê (cycle) CHỨA một ngày ISO cho trước — trả về ngày bắt đầu kỳ và ngày chốt kỳ đó.
// Nếu dateISO rơi đúng vào ngày chốt, nó thuộc kỳ SẮP chốt hôm đó (không phải kỳ mới bắt đầu).
export function creditCycleForDate(dateISO, closingDay) {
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
export function creditChargesUpTo(transactions, today, excludeId) {
  return transactions
    .filter((t) => t.id !== excludeId && t.paymentMethod === "credit" && t.type === "expense" && t.date <= today)
    .reduce((s, t) => s + t.amount, 0);
}

// Hiệu ứng của SỔ CÁI thẻ tín dụng (fin_credit_card_ledger) tính đến hết ngày `today`:
// "payment"/"cashback" luôn làm GIẢM dư nợ; "adjustment" mang dấu riêng do người dùng tự chọn
// lúc nhập (dương = tăng dư nợ, âm = giảm dư nợ) nên cộng thẳng, không đảo dấu.
export function creditLedgerEffectUpTo(ledger, today) {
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
export function computeCreditDebt(transactions, ledger, today, excludeId) {
  const charged = creditChargesUpTo(transactions, today, excludeId);
  const { reduce, adjust } = creditLedgerEffectUpTo(ledger, today);
  return charged - reduce + adjust;
}

// Tổng hợp trạng thái thẻ tín dụng để hiển thị ở tab "Thẻ tín dụng", tính theo mốc "today"
// (dạng ISO). settings = { limit, closingDay, graceDays }. ledger = mảng fin_credit_card_ledger
// đã map (xem mapCreditLedgerRow). Trả về null nếu chưa có settings.
export function getCreditCardStatus(transactions, settings, today, ledger) {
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
export const CREDIT_PAY_IDS_RE = /\s*⟦([^⟧]*)⟧\s*$/;

export function parseCreditPaymentNote(note) {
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
export function buildCreditPaymentNote(items, extraNote, refundUsed) {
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
export function planCreditPayment({ transactions, ledger, settings, today, txAmounts, excludeEntryId, bankBalance }) {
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
