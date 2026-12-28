// ---------- Helpers ----------
export const fmt = (n) => (n || 0).toLocaleString("vi-VN") + " đ";

export const HIDDEN_MASK = "******";

export const mfmt = (n, hidden) => (hidden ? HIDDEN_MASK : fmt(n));

export const mShort = (v, hidden) => (hidden ? "***" : shortMoney(v));

export const shortMoney = (v) => {
  if (!v) return "0";
  if (v >= 1000000) { const n = v / 1000000; return `${Number.isInteger(n) ? n : n.toFixed(1)}tr`; }
  if (v >= 1000) return `${Math.round(v / 1000)}k`;
  return `${v}`;
};

export const niceMax = (max) => {
  if (max <= 0) return 0;
  const padded = max * 1.25;
  const magnitude = Math.pow(10, Math.floor(Math.log10(padded)) - 1);
  return Math.ceil(padded / magnitude) * magnitude;
};

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

// ---------- Xuất file CSV (mở được bằng Excel / Google Sheets để tự phân tích) ----------
// Không cần cài thêm thư viện nào (không dùng xlsx) — chỉ dựng 1 chuỗi CSV thuần rồi tải về
// bằng Blob, cách này chạy được trên mọi trình duyệt, kể cả trên "app" (mobile).
export function csvEscape(value) {
  const s = value === null || value === undefined ? "" : String(value);
  // Nếu ô có dấu phẩy, dấu ngoặc kép, hoặc xuống dòng thì phải bọc trong "..." và nhân đôi dấu " bên trong.
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function downloadCsv(filename, headerRow, dataRows) {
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

// Chuẩn hoá chuỗi để tìm kiếm không phân biệt hoa/thường và dấu tiếng Việt.
export function normalizeSearchVN(s) {
  return (s || "")
    .toString()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}
