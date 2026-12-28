import { useState, useRef, useEffect, useMemo, useLayoutEffect } from "react";
import { Landmark, Banknote, CreditCard, Check, X, Download, Search, Pencil, Trash2, ArrowLeftRight } from "lucide-react";
import { todayISO, monthEnd, monthLabel, dayLabel, formatDateVN } from "../lib/date.js";
import { WALLET_HISTORY_FALLBACK_HEIGHT, COLUMN_GAP, MOBILE_JOURNAL_MAX_HEIGHT } from "../lib/constants.js";
import { downloadCsv, mfmt } from "../lib/format.js";
import { computeCreditDebt } from "../lib/credit.js";
import { T } from "../lib/theme.js";
import { SelectWithDelete, DateInputVN, PaymentMethodBadge } from "../components/common.jsx";
import { ConfirmModal } from "../components/modals.jsx";

export function EntryTab({
  transactions, month, categories, budgets, viewMode = "web", hideAmounts,
  onAddTransaction, onUpdateTransaction, onDeleteTransaction, onAddIncomeCategory, onAddSubcategory,
  onDeleteCategory, onDeleteSubcategory,
  walletBalances, walletTransfers, onAddWalletTransfer, onDeleteWalletTransfer,
  creditCardSettings, creditLedger, hasCredit = false,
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
    if (t.paymentMethod === "credit" && !hasCredit) { alert("Đây là giao dịch thẻ tín dụng. Cần được cấp quyền thẻ tín dụng để sửa."); return; }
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
              ...(hasCredit && form.type === "expense" ? [{ key: "credit", label: "Thẻ tín dụng", icon: CreditCard }] : []),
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

// Panel nhỏ để "rút tiền mặt" / "nộp tiền vào tài khoản" — chuyển đổi qua lại giữa 2 ví,
// không đổi tổng số dư. Đặt ngay dưới form "Ghi thu / chi mới".
export function WalletTransferPanel({ walletBalances, onAddWalletTransfer, hideAmounts, mobile }) {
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
export function WalletTransferHistory({ walletTransfers, month, onDeleteWalletTransfer, hideAmounts, mobile, containerRef }) {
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
