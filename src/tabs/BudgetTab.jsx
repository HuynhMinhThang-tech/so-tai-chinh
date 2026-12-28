import { ArrowLeftRight, Trash2, Check, X, Plus, AlertTriangle, PlusCircle, Pencil } from "lucide-react";
import { useMemo, useRef, useState, useEffect } from "react";
import { T, colorFor } from "../lib/theme.js";
import { mfmt } from "../lib/format.js";
import { budgetAmountOf } from "../lib/budget.js";
import { monthLabel } from "../lib/date.js";
import { SelectWithDelete } from "../components/common.jsx";
import { TopUpBudgetModal, TransferBudgetModal, ConfirmModal } from "../components/modals.jsx";

// Lịch sử các lượt "chuyển ngân sách" giữa 2 danh mục trong tháng đang xem — hiển thị gọn bên
// dưới danh sách ngân sách theo danh mục, giống cách "Lịch sử chuyển đổi tiền mặt ⇄ tài khoản"
// hiển thị bên dưới nhật ký ở tab "Ghi chép thu chi". Dùng chung cho cả giao diện Web lẫn App —
// chỉ khác chiều cao tối đa hiển thị trước khi cuộn (App thấp hơn cho vừa màn hình điện thoại).
export function BudgetTransferHistory({ transfers, onDelete, hideAmounts, mobile }) {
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

export function BudgetTab({ budgets, month, categories, transactions, hideAmounts, viewMode = "web", onAddExpenseCategory, onUpsertBudget, onDeleteBudget, onDeleteCategory, cumulativeUnallocated, budgetTransfers, onTransferBudget, onDeleteBudgetTransfer }) {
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
