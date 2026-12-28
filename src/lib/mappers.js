/* ---------- mapping: hàng dữ liệu Supabase (snake_case) <-> object dùng trong UI (camelCase) ---------- */
export function mapCategoriesFromRows(catRows, subRows) {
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

export function mapTransactionRow(row) {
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

export function mapWalletTransferRow(row) {
  return { id: row.id, date: row.date, direction: row.direction, amount: Number(row.amount), note: row.note || "", createdAt: row.created_at };
}

// Sổ cái thẻ tín dụng (fin_credit_card_ledger) — xem khối comment "THẺ TÍN DỤNG" ở trên.
// type: "payment" (trả nợ, luôn dương) | "cashback" (hoàn tiền, luôn dương) |
// "adjustment" (điều chỉnh, có thể âm/dương). wallet chỉ có giá trị khi type === "payment".
export function mapCreditLedgerRow(row) {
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

export function mapBudgetTransferRow(row) {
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

export function mapBudgetsFromRows(rows) {
  const budgets = {};
  (rows || []).forEach((r) => {
    if (!budgets[r.month]) budgets[r.month] = { total: null, categories: {} };
    budgets[r.month].categories[r.category] = Number(r.amount);
  });
  return budgets;
}
