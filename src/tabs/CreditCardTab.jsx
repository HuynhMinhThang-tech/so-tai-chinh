import { useState, useMemo, useRef, useEffect } from "react";
import { CreditCard, TrendingUp, Landmark, Pencil, Check, ChevronDown, Download, Search, X, Trash2 } from "lucide-react";
import { T } from "../lib/theme.js";
import { getCreditCardStatus, planCreditPayment, parseCreditPaymentNote } from "../lib/credit.js";
import { todayISO, daysFromToday, localISODate, formatDateVN, monthEnd, monthLabel } from "../lib/date.js";
import { mfmt, normalizeSearchVN, downloadCsv } from "../lib/format.js";
import { KpiCard, DateInputVN } from "../components/common.jsx";
import { MOBILE_JOURNAL_MAX_HEIGHT } from "../lib/constants.js";
import { ConfirmModal, PayConfirmModal } from "../components/modals.jsx";

// ---------- Tab "Thẻ tín dụng" (tách riêng khỏi Tổng quan) ----------
// Gồm: KPI dư nợ theo kỳ (giống cách app ngân hàng hiển thị "Dư nợ cuối kỳ" / "Dư nợ hiện
// tại"), khối "Khả năng thanh toán" (so sánh dư nợ với tiền mặt + tài khoản thật đang có), form
// cài đặt thẻ, form ghi sổ cái (trả nợ / hoàn tiền / điều chỉnh) và lịch sử riêng của thẻ (hợp
// nhất giao dịch quẹt thẻ + sổ cái). Xem giải thích đầy đủ cơ chế ở khối comment "THẺ TÍN DỤNG"
// phía trên hàm getCreditCardStatus.
export function CreditCardTab({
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
