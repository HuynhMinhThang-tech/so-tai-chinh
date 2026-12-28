import { useMemo, useState, useEffect } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { T, colorFor } from "../lib/theme.js";
import { budgetAmountOf } from "../lib/budget.js";
import { mfmt } from "../lib/format.js";
import { monthLabel } from "../lib/date.js";

// ---------- Tab 2: Cash flow tree ----------
export function TreeStyles() {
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

export function NodeBox({ children, className = "", style }) {
  return <div className={`rounded-xl px-3 py-2 text-left min-w-[140px] ${className}`} style={style}>{children}</div>;
}

export function CashFlowTab({ transactions, month, budgets, viewMode = "web", hideAmounts, cumulativeUnallocated, carryOverBalance = 0 }) {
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
