import { Monitor, Smartphone, EyeOff, Eye, ChevronDown, X, Banknote, CreditCard, Landmark } from "lucide-react";
import { useState, useRef, useEffect } from "react";
import { T } from "../lib/theme.js";
import { formatDateVN } from "../lib/date.js";
import { mfmt } from "../lib/format.js";
import { getGreetingPeriod, displayNameOf } from "../lib/constants.js";

// ---------- Small UI atoms ----------
// "breakdown" (tuỳ chọn): danh sách các dòng nhỏ giải thích các thành phần cộng lại thành
// "value" ở trên — dùng cho trường hợp "Tổng thu nhập tháng" giờ gồm cả số dư mang sang từ
// tháng trước cộng với thu nhập thật của tháng này, để người dùng nhìn ra ngay 2 phần đó.
// Thẻ luôn cao bằng NHAU trong cùng 1 hàng (nhờ "h-full" + grid cha có "items-stretch"), và nội
// dung được CĂN GIỮA theo chiều dọc ("justify-center") — nhờ vậy các thẻ không có "breakdown"
// (ngắn hơn) vẫn nhìn cân đối, không bị dồn hết lên trên rồi để trống mảng lớn phía dưới.
export function KpiCard({ icon: Icon, label, value, accent, breakdown, valueClass = "text-2xl" }) {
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

export function MonthPicker({ value, onChange, className = "" }) {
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

export function ViewToggle({ value, onChange, full = false }) {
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

export function IconViewToggle({ value, onChange }) {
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

export function AmountVisibilityToggle({ hidden, onChange, full = false }) {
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
export function DateInputVN({ value, onChange, min, max, wrapperClassName = "", fieldClassName, style, placeholder = "dd/mm/yyyy", inputRef }) {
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

// ---------- Ô chọn dùng cho bộ lọc của biểu đồ "Chi tiêu theo thứ trong tuần" ----------
export function FilterSelect({ label, value, onChange, options, placeholder, disabled, allowEmpty = true }) {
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

// Dropdown tuỳ biến thay cho <select> gốc — cho phép có nút "X" xoá ngay bên cạnh mỗi lựa
// chọn (danh mục / chi tiết), vì <select> gốc của trình duyệt không thể chèn nút bấm vào
// từng dòng. Dùng khi danh sách càng ngày càng dài, cần xoá bớt danh mục không cần nữa.
export function SelectWithDelete({ value, onChange, options, placeholder, disabled, onDeleteOption, deleteTitle, addNewLabel, onAddNew }) {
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
export function PaymentMethodBadge({ method, creditPaid, creditPaidAmount = 0, amount = 0, hideAmounts }) {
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

// ---------- Lời chào theo khung giờ (buổi sáng / chiều / tối) ----------
export function Greeting({ session, className = "", style }) {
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
