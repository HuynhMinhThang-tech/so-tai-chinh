import { useState, useEffect } from "react";
import { ArrowLeftRight, PlusCircle, Plus } from "lucide-react";
import { T } from "../lib/theme.js";
import { formatDateVN } from "../lib/date.js";
import { mfmt } from "../lib/format.js";
import { SelectWithDelete } from "./common.jsx";

// Panel xác nhận THANH TOÁN THẺ TÍN DỤNG — thay vì nhồi tất cả thông tin vào 1 đoạn văn cảnh báo
// (khó đọc khi có nhiều giao dịch), hiển thị như một bảng thông tin: liệt kê từng giao dịch được
// chọn (số tiền trả đợt này, "Trả hết"/"Một phần" + số còn lại), rồi tới phần tổng kết số tiền.
export function PayConfirmModal({ open, title, items, payDate, payTotal, refundUsed, payTransfer, confirmLabel, paying, insufficientMsg, onConfirm, onCancel, hideAmounts }) {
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
export function ConfirmModal({ open, title = "Xác nhận xoá", message, confirmLabel = "Xoá", cancelLabel = "Hủy", confirmColor = T.rustSolid, onConfirm, onCancel }) {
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

// ---------- Tab: Budget (lập ngân sách) ----------
// Panel chuyển ngân sách qua lại giữa 2 danh mục (VD: Mua sắm còn dư 84k -> chuyển thẳng
// sang Di chuyển), thay vì phải xoá hạn mức cũ -> chờ về "Chưa phân bổ" -> rồi lập lại hạn
// mức mới cho danh mục kia. Số tiền tối đa được phép chuyển đi = phần "còn lại" (hạn mức
// đã lập trừ đi số đã chi) của danh mục nguồn — phần đã chi rồi thì không thể chuyển đi nữa.
export function TransferBudgetModal({ open, fromName, maxAmount, targetOptions, hideAmounts, onConfirm, onCancel }) {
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
export function TopUpBudgetModal({ open, categoryName, currentBudget, maxAmount, hideAmounts, onConfirm, onCancel }) {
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
