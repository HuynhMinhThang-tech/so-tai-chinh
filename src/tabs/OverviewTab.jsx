import { useMemo, useState, useEffect, useRef } from "react";
import { ChevronRight, TrendingUp, PiggyBank, TrendingDown, Wallet, Banknote, Landmark, CreditCard, ChevronDown } from "lucide-react";
import { ResponsiveContainer, BarChart, CartesianGrid, XAxis, YAxis, Tooltip, Bar, LabelList, Cell, Legend, PieChart, Pie } from "recharts";
import { CHART_HEX, NEUTRAL_BAR_COLORS_BY_THEME, neutralColorFor, T, CHART_COLORS_BY_THEME, colorFor } from "../lib/theme.js";
import { budgetAmountOf, computeCumulativeBalanceUpTo } from "../lib/budget.js";
import { weekdayOf, VN_WEEKDAY_ORDER, VN_WEEKDAY_LABELS, monthLabel, monthEnd, todayISO, daysFromToday, localISODate, formatDateVN } from "../lib/date.js";
import { mfmt, mShort, niceMax } from "../lib/format.js";
import { FilterSelect, KpiCard } from "../components/common.jsx";
import { getCreditCardStatus } from "../lib/credit.js";

// Tính vị trí nhãn % cho biểu đồ pie/donut. Nhãn được xếp thành 2 cột thẳng (trái/phải) nằm NGOÀI
// vòng tròn, cách nhau tối thiểu 1 dòng chữ nên không đè lên nhau hay đè lên biểu đồ, kể cả khi
// nhiều lát rất nhỏ nằm sát nhau.
export const RADIAN = Math.PI / 180;

export function buildPieLabelPositions(data, cx, cy, outerRadius) {
  const total = data.reduce((s, d) => s + (d.value || 0), 0) || 1;
  let acc = 0;
  const items = data.map((d) => {
    const midFrac = (acc + d.value / 2) / total;
    acc += d.value;
    const midAngle = 90 - midFrac * 360; // khớp với startAngle=90 / endAngle=-270 (theo chiều kim đồng hồ, bắt đầu từ 12 giờ)
    const cos = Math.cos(-midAngle * RADIAN);
    const sin = Math.sin(-midAngle * RADIAN);
    const side = cos >= 0 ? "right" : "left";
    return {
      ...d, side,
      anchorX: cx + outerRadius * cos,
      anchorY: cy + outerRadius * sin,
      elbowX: cx + (outerRadius + 10) * cos,
      elbowY: cy + (outerRadius + 10) * sin,
      x: cx + (side === "right" ? 1 : -1) * (outerRadius + 30),
      y: cy + (outerRadius + 14) * sin,
    };
  });
  const top = 8;
  const bottom = cy * 2 - 8; // cy nằm giữa khung biểu đồ
  ["left", "right"].forEach((side) => {
    const group = items.filter((it) => it.side === side).sort((a, b) => a.y - b.y);
    const gap = Math.min(16, (bottom - top) / Math.max(group.length - 1, 1));
    // Lượt 1: đẩy xuống cho đủ khoảng cách. Lượt 2: nếu tràn đáy thì đẩy ngược lên.
    group.forEach((it, i) => { it.y = Math.max(it.y, i ? group[i - 1].y + gap : top); });
    for (let i = group.length - 1; i >= 0; i--) {
      group[i].y = Math.min(group[i].y, i === group.length - 1 ? bottom : group[i + 1].y - gap);
    }
  });
  return items;
}

export function WeekdaySpendingCard({ transactions, categories, month, hideAmounts, viewMode = "web", theme = "light" }) {
  const mobile = viewMode === "app";
  // Màu thật (không phải var()) cho các thuộc tính SVG của recharts — xem comment ở CHART_HEX.
  const CT = CHART_HEX[theme] || CHART_HEX.light;
  const NEUTRAL_CP = NEUTRAL_BAR_COLORS_BY_THEME[theme] || NEUTRAL_BAR_COLORS_BY_THEME.light;
  const chartUI = {
    axisFont: mobile ? 9 : 11,
    labelFont: mobile ? 9 : 11,
    chartHeight: mobile ? 230 : 260,
  };

  // Danh sách các tháng có phát sinh chi tiêu, để đổ vào bộ lọc "THÁNG" (luôn có tháng hiện tại).
  // Chỉ tính tháng có PHẦN ĐÃ TÍNH LÀ CHI THẬT (budgetAmountOf > 0) — thẻ tín dụng chưa trả đồng
  // nào thì chưa tính; trả một phần thì đã tính phần đó (xem comment ở computeCumulativeUnallocated).
  const availableMonths = useMemo(() => {
    const set = new Set(
      transactions.filter((t) => t.type === "expense" && budgetAmountOf(t) > 0).map((t) => t.date.slice(0, 7))
    );
    set.add(month);
    return Array.from(set).sort().reverse();
  }, [transactions, month]);

  const [filterMonth, setFilterMonth] = useState(month);
  const [filterCategory, setFilterCategory] = useState("");
  const [filterSubcategory, setFilterSubcategory] = useState("");
  // Mức đang "khoan sâu" tới: drillDay = thứ đang chọn (0-6), drillCategory = danh mục đang chọn.
  const [drillDay, setDrillDay] = useState(null);
  const [drillCategory, setDrillCategory] = useState(null);

  // "Chi tiết" chỉ có lựa chọn khi đã chọn 1 "Danh mục" cụ thể.
  const subOptionsForFilter = useMemo(() => {
    if (!filterCategory) return [];
    const cat = categories.expense.find((c) => c.name === filterCategory);
    return cat ? cat.subs : [];
  }, [categories, filterCategory]);

  const resetDrill = () => { setDrillDay(null); setDrillCategory(null); };
  const handleMonthChange = (v) => { setFilterMonth(v); resetDrill(); };
  const handleCategoryChange = (v) => { setFilterCategory(v); setFilterSubcategory(""); resetDrill(); };
  const handleSubcategoryChange = (v) => { setFilterSubcategory(v); resetDrill(); };

  // Tập giao dịch CHI TIÊU khớp với 3 bộ lọc phía trên (chưa tính phần khoan sâu theo thứ).
  // Loại trừ thẻ tín dụng CHƯA trả đồng nào (xem comment ở availableMonths bên trên).
  const baseFiltered = useMemo(() => transactions.filter((t) =>
    t.type === "expense" &&
    budgetAmountOf(t) > 0 &&
    t.date.startsWith(filterMonth) &&
    (!filterCategory || t.category === filterCategory) &&
    (!filterSubcategory || t.subcategory === filterSubcategory)
  ), [transactions, filterMonth, filterCategory, filterSubcategory]);

  // Số cấp còn có thể khoan sâu thêm, tuỳ theo bộ lọc Danh mục/Chi tiết đang chọn:
  //  - Chưa chọn gì            -> khoan được 2 cấp (thứ -> danh mục -> chi tiết)
  //  - Đã chọn Danh mục        -> khoan được 1 cấp (thứ -> chi tiết, vì danh mục đã cố định)
  //  - Đã chọn cả 2            -> không khoan thêm được nữa (đã ở mức chi tiết nhất)
  const maxDepth = filterSubcategory ? 0 : filterCategory ? 1 : 2;

  const dayFiltered = useMemo(() => {
    if (drillDay === null) return null;
    return baseFiltered.filter((t) => weekdayOf(t.date) === drillDay);
  }, [baseFiltered, drillDay]);

  let level = 0;
  if (drillDay !== null) level = 1;
  if (drillDay !== null && drillCategory !== null) level = 2;

  const chartData = useMemo(() => {
    if (level === 0) {
      const totals = {};
      VN_WEEKDAY_ORDER.forEach((wd) => (totals[wd] = 0));
      baseFiltered.forEach((t) => { totals[weekdayOf(t.date)] += budgetAmountOf(t); });
      return VN_WEEKDAY_ORDER.map((wd) => ({ key: wd, name: VN_WEEKDAY_LABELS[wd], value: totals[wd], color: CT.ink }));
    }
    if (level === 1) {
      // Nếu chưa chọn Danh mục ở bộ lọc trên -> khoan theo danh mục; nếu đã chọn rồi (cố định
      // 1 danh mục) thì khoan thẳng theo chi tiết luôn (không cần thêm 1 cú bấm nữa).
      const groupByCategory = !filterCategory;
      const totals = {};
      (dayFiltered || []).forEach((t) => {
        const key = groupByCategory ? t.category : (t.subcategory || "Khác");
        totals[key] = (totals[key] || 0) + budgetAmountOf(t);
      });
      return Object.entries(totals).map(([name, value], i) => ({ name, value, color: neutralColorFor(name, i, NEUTRAL_CP) })).sort((a, b) => b.value - a.value);
    }
    const totals = {};
    (dayFiltered || []).filter((t) => t.category === drillCategory).forEach((t) => {
      const key = t.subcategory || "Khác";
      totals[key] = (totals[key] || 0) + budgetAmountOf(t);
    });
    return Object.entries(totals).map(([name, value], i) => ({ name, value, color: neutralColorFor(name, i, NEUTRAL_CP) })).sort((a, b) => b.value - a.value);
  }, [level, baseFiltered, dayFiltered, filterCategory, drillCategory, theme]);

  const total = useMemo(() => chartData.reduce((s, d) => s + d.value, 0), [chartData]);

  const canDrillFurther = level < maxDepth;

  const handleBarClick = (data) => {
    if (!canDrillFurther || !data) return;
    const entry = data.payload || data;
    if (level === 0) setDrillDay(entry.key);
    else if (level === 1 && !filterCategory) setDrillCategory(entry.name);
  };

  const title = level === 0
    ? "Chi tiêu theo thứ trong tuần"
    : level === 1
      ? `Chi tiêu theo ${filterCategory ? "chi tiết" : "danh mục"} — ${VN_WEEKDAY_LABELS[drillDay]}`
      : `Chi tiêu theo chi tiết — ${drillCategory}`;

  return (
    <div className="rounded-2xl bg-white p-4">
      <div className="flex items-start justify-between gap-3 mb-3 flex-wrap">
        <h3 className="text-sm font-medium" style={{ color: T.ink }}>{title}</h3>
        <p className="text-2xl font-medium ff-mono shrink-0" style={{ color: T.ink }}>{mfmt(total, hideAmounts)}</p>
      </div>

      <div className={`grid gap-3 mb-3 ${mobile ? "grid-cols-1" : "grid-cols-3"}`}>
        <FilterSelect
          label="THÁNG"
          value={filterMonth}
          onChange={handleMonthChange}
          options={availableMonths.map((ym) => ({ value: ym, label: monthLabel(ym) }))}
          allowEmpty={false}
        />
        <FilterSelect
          label="DANH MỤC"
          value={filterCategory}
          onChange={handleCategoryChange}
          options={categories.expense.map((c) => ({ value: c.name, label: c.name }))}
          placeholder="Tất cả danh mục"
        />
        <FilterSelect
          label="CHI TIẾT"
          value={filterSubcategory}
          onChange={handleSubcategoryChange}
          options={subOptionsForFilter.map((s) => ({ value: s, label: s }))}
          placeholder={filterCategory ? "Tất cả chi tiết" : "— Chọn danh mục trước —"}
          disabled={!filterCategory}
        />
      </div>

      {level > 0 && (
        <div className="flex items-center gap-1.5 text-xs mb-3 flex-wrap">
          <button type="button" onClick={resetDrill} className="font-medium" style={{ color: T.sage }}>Tất cả</button>
          <ChevronRight size={12} style={{ color: T.muted }} />
          <button
            type="button"
            onClick={() => setDrillCategory(null)}
            className="font-medium"
            style={{ color: level === 1 ? T.ink : T.sage }}
          >
            {VN_WEEKDAY_LABELS[drillDay]}
          </button>
          {level === 2 && (
            <>
              <ChevronRight size={12} style={{ color: T.muted }} />
              <span className="font-medium" style={{ color: T.ink }}>{drillCategory}</span>
            </>
          )}
        </div>
      )}

      {chartData.length === 0 || total === 0 ? (
        <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu phù hợp với bộ lọc hiện tại.</p>
      ) : (
        <div style={{ width: "100%", height: chartUI.chartHeight }} className="mt-2">
          <ResponsiveContainer>
            <BarChart data={chartData} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: chartUI.axisFont, fill: CT.muted }}
                interval={0}
                angle={mobile ? -30 : 0}
                textAnchor={mobile ? "end" : "middle"}
                height={mobile ? 50 : 30}
              />
              <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
              <Tooltip cursor={{ fill: CT.border, opacity: 0.45 }} formatter={(v) => [mfmt(v, hideAmounts), "Số tiền"]} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
              <Bar
                dataKey="value"
                radius={[4, 4, 0, 0]}
                onClick={handleBarClick}
                cursor={canDrillFurther ? "pointer" : "default"}
              >
                <LabelList dataKey="value" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted }} />
                {chartData.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

// ---------- Tab 1: Overview ----------
export function OverviewTab({ transactions, month, budgets, categories, hideAmounts, viewMode = "web", walletBalances, isActive = true, cumulativeUnallocated, carryOverBalance = 0, theme = "light", creditCardSettings, creditLedger, hasCredit = false }) {
  const mobile = viewMode === "app";
  // Màu thật (không phải var()) cho các thuộc tính SVG của recharts — xem comment ở CHART_HEX.
  const CT = CHART_HEX[theme] || CHART_HEX.light;
  const CP = CHART_COLORS_BY_THEME[theme] || CHART_COLORS_BY_THEME.light;
  // Kích thước chữ / góc nghiêng trục biểu đồ co giãn theo giao diện đang xem: ở "app"
  // (màn hình hẹp) chữ cần nhỏ hơn và nhãn trục X cần nghiêng nhiều hơn để không bị chật/đè chữ.
  const chartUI = {
    axisFont: mobile ? 9 : 11,
    // Nhãn tên danh mục ở trục X của biểu đồ "Ngân sách so với thực chi" — nhỏ hơn axisFont
    // thường một chút, vì tên danh mục (VD: "Cho ba má, bà ngoại, bé Ngọc") khá dài, dễ bị chật.
    categoryAxisFont: mobile ? 8 : 9.5,
    legendFont: mobile ? 10 : 12,
    labelFont: mobile ? 9 : 11,
    pctFont: mobile ? 10 : 12,
    xAngle: mobile ? -40 : -15,
    xHeight: mobile ? 68 : 50,
    chartHeight: mobile ? 240 : 280,
    pieHeight: mobile ? 200 : 220,
    // độ rộng 1 cột-ngày khi xem trên "app": đủ để 7 ngày gần nhất vừa khít vùng nhìn thấy
    dayColWidth: 46,
  };
  // txMonth KHÔNG loại giao dịch thẻ tín dụng nữa — mọi nơi đọc số tiền "đã chi thực tế" của từng
  // giao dịch dùng budgetAmountOf(t) thay vì t.amount thẳng: với giao dịch quẹt thẻ, hàm đó trả về
  // ĐÚNG phần đã trả (creditPaidAmount), nên trả một phần (VD 500k/1.5tr) đã tính NGAY 500k đó là
  // chi thật, phần còn lại (1tr) vẫn là nợ thẻ, chưa tính (xem comment ở computeCumulativeUnallocated).
  const txMonth = useMemo(
    () => transactions.filter((t) => t.date.startsWith(month)),
    [transactions, month]
  );
  const totalIncome = txMonth.filter((t) => t.type === "income").reduce((s, t) => s + t.amount, 0);
  const totalExpense = txMonth.filter((t) => t.type === "expense").reduce((s, t) => s + budgetAmountOf(t), 0);
  // "Tổng thu nhập tháng" hiển thị ở KPI đầu trang = thu nhập THẬT của tháng này CỘNG THÊM số
  // dư còn lại từ cuối tháng trước ("carry-over") — số dư này KHÔNG phải một giao dịch thật,
  // chỉ là con số suy ra để biết tổng "nguồn tiền" đang có sẵn tính đến thời điểm hiện tại.
  const totalIncomeWithCarryOver = totalIncome + carryOverBalance;
  // KPI "Số dư" hiển thị ở đầu trang: số dư LŨY KẾ (tiền mặt + tài khoản CỘNG DỒN mọi giao dịch
  // từ trước tới nay) tính đến CUỐI tháng đang lọc — khớp đúng ý nghĩa với 2 ô "Tiền mặt hiện
  // có" / "Tiền trong tài khoản" bên dưới (vốn cũng là số lũy kế, không reset theo tháng).
  // Nhờ vậy khi xem một tháng chưa có giao dịch nào (VD tháng tới), KPI này vẫn hiện đúng số
  // tiền thực tế đang có trong ví — thay vì hiện 0đ gây hiểu lầm là "hết tiền".
  // Dùng chung computeCumulativeBalanceUpTo (đã loại trừ thẻ tín dụng) — xem comment ở hàm đó.
  const cumulativeBalance = useMemo(
    () => computeCumulativeBalanceUpTo(transactions, monthEnd(month)),
    [transactions, month]
  );

  // ---- Gộp THẺ TÍN DỤNG CHƯA THANH TOÁN vào 2 KPI "Tổng chi tiêu" và "Số dư tháng này" (phần
  // ĐÃ thanh toán đã nằm sẵn trong txMonth/totalExpense ở trên rồi — xem comment txMonth phía
  // trên — nên ở đây CHỈ cộng thêm phần CHƯA trả, tránh đếm trùng) ----
  // 1) Tổng chi tiêu = chi tiền mặt/chuyển khoản (đã gồm cả thẻ ĐÃ trả) + các khoản QUẸT THẺ
  //    CHƯA trả trong CÙNG THÁNG LỊCH (tính theo ngày quẹt). KHÔNG dùng "Phát sinh kỳ này"
  //    (spendThisCycle): con số đó tính theo kỳ sao kê, luôn lấy mốc "hôm nay" và reset về 0 sau
  //    ngày chốt — dùng nó sẽ làm KPI tụt xuống đúng ngày chốt dù khoản nợ vẫn còn đó.
  const creditExpenseMonth = useMemo(
    () => transactions
      .filter((t) => t.date.startsWith(month) && t.paymentMethod === "credit" && t.type === "expense" && !t.creditPaid)
      .reduce((s, t) => s + (t.amount - (t.creditPaidAmount || 0)), 0),
    [transactions, month]
  );
  const totalExpenseAll = totalExpense + creditExpenseMonth;
  // 2) Số dư tháng này = tiền thật đang có (tiền mặt + tài khoản) TRỪ TỔNG DƯ NỢ THẺ, cả 2 vế đều
  //    tính lũy kế đến hết tháng đang xem. Dùng tổng dư nợ (computeCreditDebt — gồm cả phần đã
  //    chốt chưa trả) chứ không dùng riêng phần "phát sinh kỳ này", nên qua ngày chốt sao kê số
  //    này KHÔNG đổi; khi trả thẻ từ tài khoản thì tiền thật và dư nợ cùng giảm nên cũng KHÔNG đổi.
  //    "Tiền thật" ở đây đã trừ các khoản TRẢ NỢ thẻ trong sổ cái (computeCumulativeBalanceUpTo
  //    chỉ tính từ giao dịch nên không trừ khoản này) — khớp với "Tiền mặt hiện có" + "Tiền trong
  //    tài khoản" ở tháng hiện tại.
  const balanceCutoff = monthEnd(month);
  const creditPaymentsToDate = useMemo(
    () => (creditLedger || [])
      .filter((e) => e.type === "payment" && e.date <= balanceCutoff)
      .reduce((s, e) => s + e.amount, 0),
    [creditLedger, balanceCutoff]
  );
  // Tách dư nợ tính tới cuối tháng đang xem (balanceCutoff) thành 2 phần KHÔNG GỘP LẪN VÀO NHAU:
  //  - closedDebtAtCutoff = "Dư nợ đã chốt (cần trả)": phần thuộc kỳ sao kê ĐÃ CHỐT trước đó, đã
  //    có hạn thanh toán cụ thể — y hệt "Dư nợ cuối kỳ" ở tab Thẻ tín dụng (lastClosed.amount).
  //  - openDebtAtCutoff = "Phát sinh chưa chốt": phần quẹt thẻ thuộc kỳ ĐANG MỞ tại thời điểm
  //    balanceCutoff, chưa có hạn trả — y hệt "Phát sinh kỳ này (chưa chốt)" ở card bên dưới.
  //  Gọi lại ĐÚNG getCreditCardStatus (dùng chung với tab Thẻ tín dụng) nhưng lấy mốc balanceCutoff
  //  thay vì "hôm nay", để khớp đúng tháng đang xem thay vì luôn lấy kỳ hiện tại.
  //  totalDebt = closedDebtAtCutoff + openDebtAtCutoff (vẫn đúng 1 số dùng cho netBalance), nhưng
  //  phần HIỂN THỊ ở breakdown bên dưới tách riêng 2 dòng này, không còn gộp chung "Dư nợ thẻ tín
  //  dụng" nữa — để không bị hiểu nhầm là cộng dồn cả phần trước và sau ngày chốt vào làm một.
  const creditStatusAtCutoff = useMemo(
    () => getCreditCardStatus(transactions, creditCardSettings, balanceCutoff, creditLedger),
    [transactions, creditCardSettings, creditLedger, balanceCutoff]
  );
  const creditDebtAtCutoff = creditStatusAtCutoff.current.totalDebt;
  const closedDebtAtCutoff = creditStatusAtCutoff.lastClosed.amount;
  const openDebtAtCutoff = creditDebtAtCutoff - closedDebtAtCutoff;
  const realCash = cumulativeBalance - creditPaymentsToDate;
  const netBalance = realCash - creditDebtAtCutoff;

  // 2 KPI "mượn" từ tab Thẻ tín dụng để xem nhanh ngay ở Tổng quan, KHÔNG tính lại công thức —
  // gọi thẳng đúng hàm getCreditCardStatus dùng chung với tab "Thẻ tín dụng" nên luôn khớp nhau.
  const creditStatus = useMemo(
    () => getCreditCardStatus(transactions, creditCardSettings, todayISO(), creditLedger),
    [transactions, creditCardSettings, creditLedger]
  );
  // Số ngày còn lại tới ngày chốt sao kê + hạn thanh toán DỰ KIẾN của kỳ hiện tại (chốt sao kê
  // + số ngày ân hạn) — hiển thị ở 2 dòng breakdown của thẻ "Phát sinh kỳ này", giống hệt cách
  // tính ở tab "Thẻ tín dụng" (xem comment "currentDueDate" trong CreditCardTab) để 2 nơi luôn khớp nhau.
  const creditCloseDays = daysFromToday(creditStatus.current.closingDate);
  const creditCurrentDueDate = useMemo(() => {
    const [y, m, d] = creditStatus.current.closingDate.split("-").map(Number);
    return localISODate(new Date(y, m - 1, d + (creditCardSettings.graceDays || 0)));
  }, [creditStatus.current.closingDate, creditCardSettings.graceDays]);

  const mb = budgets[month] || { total: null, categories: {} };

  // Phân bổ dòng tiền ra theo danh mục (lv1) — dùng SỐ NGÂN SÁCH đã đặt cho từng danh mục
  // (không phải số đã chi thực tế), cộng thêm "Chưa phân bổ" (thu nhập chưa được gán vào ngân sách nào).
  const byCategory = useMemo(() => {
    const budgetedCats = mb.categories || {};
    const totalBudgeted = Object.values(budgetedCats).reduce((s, v) => s + v, 0);
    // SAU (mới): dùng "Chưa phân bổ" LŨY KẾ (kiểu YNAB, xem computeCumulativeUnallocated) làm
    // mẫu số + lát cắt "Chưa phân bổ", thay vì chỉ so với thu nhập của riêng tháng này.
    // Nếu số lũy kế đang ÂM (đã lập ngân sách vượt quá số tiền sẵn có), không cộng thêm lát cắt
    // "Chưa phân bổ" nữa — phần vượt đó được thể hiện riêng ở badge "Ngân sách vượt thu nhập".
    const denom = cumulativeUnallocated > 0 ? totalBudgeted + cumulativeUnallocated : totalBudgeted;
    const list = Object.entries(budgetedCats).map(([name, value], i) => ({
      name, value, color: colorFor(name, i, CP), pct: denom ? Math.round((value / denom) * 100) : 0,
    }));
    if (cumulativeUnallocated > 0) {
      list.push({ name: "Chưa phân bổ", value: cumulativeUnallocated, color: "#C9C4AE", pct: denom ? Math.round((cumulativeUnallocated / denom) * 100) : 0 });
    }
    list.sort((a, b) => b.value - a.value);
    return list;
  }, [mb, cumulativeUnallocated, CP]);

  // Xếp hạng danh mục chi tiêu — dạng PHÂN CẤP: cấp 1 là danh mục (tổng toàn bộ chi tiêu
  // của danh mục đó), bấm vào để mở rộng xem cấp 2 (từng chi tiết bên trong danh mục đó).
  // Cả 2 cấp đều được sắp xếp giảm dần theo số tiền.
  const byCategoryDrill = useMemo(() => {
    const map = {};
    txMonth.filter((t) => t.type === "expense").forEach((t) => {
      const amt = budgetAmountOf(t);
      if (!map[t.category]) map[t.category] = { name: t.category, value: 0, color: colorFor(t.category), subs: {} };
      map[t.category].value += amt;
      const sub = t.subcategory || "Khác";
      map[t.category].subs[sub] = (map[t.category].subs[sub] || 0) + amt;
    });
    return Object.values(map)
      .map((c) => ({
        ...c,
        subs: Object.entries(c.subs)
          .map(([name, value]) => ({ name, value }))
          .sort((a, b) => b.value - a.value),
      }))
      .sort((a, b) => b.value - a.value);
  }, [txMonth]);
  const [expandedRankCats, setExpandedRankCats] = useState(() => new Set());
  const toggleRankCat = (name) =>
    setExpandedRankCats((prev) => {
      const next = new Set(prev);
      next.has(name) ? next.delete(name) : next.add(name);
      return next;
    });
  // Khi đổi tháng, thu gọn lại từ đầu — tránh giữ trạng thái mở rộng của danh mục thuộc tháng cũ.
  useEffect(() => { setExpandedRankCats(new Set()); }, [month]);

  // So sánh hạn mức ngân sách với số tiền đã chi thực tế, theo từng danh mục đã đặt hạn mức
    const budgetVsActual = useMemo(() => {
    const spentMap = {};
    txMonth.filter((t) => t.type === "expense").forEach((t) => { spentMap[t.category] = (spentMap[t.category] || 0) + budgetAmountOf(t); });
    const list = Object.entries(mb.categories).map(([name, budget]) => ({
      name,
      "Hạn mức": budget,
      "Đã chi": spentMap[name] || 0,
    }));
    // Sắp lại theo mức độ CẦN CHÚ Ý, không theo thứ tự nhập liệu nữa:
    //  rank 0 = VƯỢT ngân sách (đã chi > hạn mức)        -> đưa lên ĐẦU, cần xử lý gấp
    //  rank 1 = còn dư ngân sách (đã chi < hạn mức)       -> ở GIỮA
    //  rank 2 = đã chi ĐỦ/HẾT đúng hạn mức (đã chi >= hạn mức, không còn dư) -> đưa xuống CUỐI
    // Trong cùng 1 nhóm, giữ nguyên thứ tự tương đối ban đầu (theo chỉ số i).
    const rankOf = (d) => {
      if (d["Đã chi"] > d["Hạn mức"]) return 0;
      if (d["Hạn mức"] > 0 && d["Đã chi"] >= d["Hạn mức"]) return 2;
      return 1;
    };
    return list
      .map((d, i) => ({ d, i, rank: rankOf(d) }))
      .sort((a, b) => a.rank - b.rank || a.i - b.i)
      .map((x) => x.d);
  }, [txMonth, mb]);
  const budgetChartMax = useMemo(
    () => niceMax(budgetVsActual.reduce((m, d) => Math.max(m, d["Hạn mức"], d["Đã chi"]), 0)),
    [budgetVsActual]
  );
  // TRƯỚC (cũ): unallocatedBudget = totalIncome(tháng này) − totalCatBudget(tháng này).
  // SAU (mới): dùng thẳng số "Chưa phân bổ" LŨY KẾ được App tính sẵn và truyền xuống —
  // xem computeCumulativeUnallocated ở đầu file để biết công thức đầy đủ.
  const unallocatedBudget = cumulativeUnallocated;
  const budgetColWidth = 100; // độ rộng ước lượng cho 1 danh mục (2 cột Hạn mức/Đã chi + nhãn)
  const budgetChartWidth = Math.max(budgetVsActual.length * budgetColWidth, budgetColWidth * 5);

  const byDay = useMemo(() => {
    const days = {};
    txMonth.forEach((t) => {
      const d = t.date.slice(8, 10);
      days[d] = days[d] || { day: d, thu: 0, chi: 0 };
      if (t.type === "income") days[d].thu += t.amount; else days[d].chi += budgetAmountOf(t);
    });
    return Object.values(days).sort((a, b) => a.day.localeCompare(b.day));
  }, [txMonth]);

  // Trên "app": biểu đồ theo ngày cuộn ngang được, mặc định cuộn tới sát mép PHẢI để
  // luôn hiện đúng 7 ngày gần nhất tính từ hôm nay trước (các ngày đã sắp xếp tăng dần
  // nên ngày mới nhất luôn nằm ở bên phải cùng); cuộn sang trái để xem lại các ngày cũ hơn.
  const dayChartScrollRef = useRef(null);
  useEffect(() => {
    if (mobile && dayChartScrollRef.current) {
      dayChartScrollRef.current.scrollLeft = dayChartScrollRef.current.scrollWidth;
    }
  }, [mobile, byDay, month]);
  const dayChartWidth = Math.max(byDay.length * chartUI.dayColWidth, chartUI.dayColWidth * 7);

  // Khoá chiều cao của thẻ "Xếp hạng danh mục chi tiêu" đúng bằng chiều cao THẬT của thẻ
  // biểu đồ tròn bên cạnh (đo bằng ResizeObserver, cập nhật lại mỗi khi nội dung/kích thước
  // đổi) — để khung ngoài luôn bằng nhau, còn phần cuộn bên trong bị giới hạn cứng theo pixel
  // đó (không tự phình ra theo số lượng dòng như CSS grid auto-size vẫn làm).
  const pieCardRef = useRef(null);
  const [pieCardHeight, setPieCardHeight] = useState(null);
  useEffect(() => {
    const el = pieCardRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        // Khi tab này bị ẩn bằng display:none (chuyển sang tab khác nhưng vẫn giữ mounted),
        // trình duyệt báo chiều cao = 0 — bỏ qua giá trị 0 này, chỉ giữ lại chiều cao THẬT
        // gần nhất đã đo được, để khi quay lại tab "Tổng quan" không bị "quên" mất chiều cao
        // cũ trong khoảnh khắc trước khi layout mới kịp đo lại.
        const h = entry.target.offsetHeight;
        if (h > 0) setPieCardHeight(h);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // Khi tab "Tổng quan" chuyển từ ẩn (display:none) sang hiện lại, chủ động đo lại ngay
  // (thay vì chỉ trông chờ ResizeObserver, vốn có thể không bắn sự kiện kịp thời trên một số
  // trình duyệt/khung web) — đây chính là điểm khắc phục lỗi "quay lại tab Tổng quan bị tràn
  // danh sách xếp hạng" từng chỉ được sửa ở giao diện "app" mà chưa sửa ở giao diện web.
  useEffect(() => {
    if (!isActive) return;
    const raf = requestAnimationFrame(() => {
      if (pieCardRef.current) setPieCardHeight(pieCardRef.current.offsetHeight);
    });
    return () => cancelAnimationFrame(raf);
  }, [isActive]);

  return (
    <div className="space-y-5">
      {/* Trên bản web: "auto-rows-fr" ép TẤT CẢ các hàng KPI cao bằng nhau (hàng nào có nội
          dung dài nhất — VD hàng có "breakdown" của "Tổng thu nhập tháng" — sẽ quyết định
          chiều cao chung cho mọi hàng), nhìn cân xứng hơn. Trên "app" (mobile) GIỮ NGUYÊN như
          cũ — mỗi thẻ 1 hàng riêng (grid-cols-1) nên không cần và không áp dụng auto-rows-fr.
          8 thẻ KPI xếp 2 dòng x 4 cột — chi tiết đầy đủ về thẻ tín dụng (sổ cái, lịch sử, khả
          năng thanh toán...) vẫn ở tab riêng "Thẻ tín dụng", đây chỉ là 2 ô xem nhanh. */}
      <div className={`grid gap-3 items-stretch ${mobile ? "grid-cols-1" : hasCredit ? "grid-cols-4 auto-rows-fr" : "grid-cols-3 auto-rows-fr"}`}>
        <KpiCard
          icon={TrendingUp}
          label="Tổng thu nhập tháng"
          value={mfmt(totalIncomeWithCarryOver, hideAmounts)}
          accent={T.green}
          breakdown={
            carryOverBalance !== 0
              ? [
                  { label: carryOverBalance >= 0 ? "Số dư tháng trước" : "Nợ tháng trước", value: mfmt(Math.abs(carryOverBalance), hideAmounts) },
                  { label: "Thu nhập tháng này", value: mfmt(totalIncome, hideAmounts) },
                ]
              : null
          }
        />
        <KpiCard icon={PiggyBank} label={unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"} value={mfmt(Math.abs(unallocatedBudget), hideAmounts)} accent={unallocatedBudget < 0 ? T.rust : T.olive} />
        <KpiCard
          icon={TrendingDown}
          label="Tổng chi tiêu"
          value={mfmt(totalExpenseAll, hideAmounts)}
          accent={T.rust}
          breakdown={
            creditExpenseMonth > 0
              ? [
                  { label: "Tiền mặt + chuyển khoản", value: mfmt(totalExpense, hideAmounts) },
                  { label: "Thẻ tín dụng (chưa trả)", value: mfmt(creditExpenseMonth, hideAmounts) },
                ]
              : null
          }
        />
        <KpiCard
          icon={Wallet}
          label="Số dư tháng này"
          value={mfmt(netBalance, hideAmounts)}
          accent={netBalance >= 0 ? T.green : T.rust}
          breakdown={
            creditDebtAtCutoff !== 0
              ? [
                  { label: "Tiền mặt + tài khoản", value: mfmt(realCash, hideAmounts) },
                  // Tách riêng 2 dòng, KHÔNG gộp chung làm một "Dư nợ thẻ tín dụng" nữa — phần đã
                  // chốt (có hạn trả cụ thể) và phần chưa chốt (mới phát sinh, chưa tới hạn) là 2
                  // khoản nợ khác bản chất, nên hiển thị tách bạch (xem comment closedDebtAtCutoff
                  // / openDebtAtCutoff ở trên). Dùng ĐÚNG tên "Dư nợ cuối kỳ" — khớp tên thẻ KPI
                  // chính ở tab Thẻ tín dụng (không bịa thêm tên khác cho cùng 1 con số), và tô màu
                  // rust khi quá hạn giống hệt accent của thẻ đó.
                  ...(closedDebtAtCutoff !== 0
                    ? [{
                        label: creditStatusAtCutoff.lastClosed.overdue ? "Dư nợ cuối kỳ (quá hạn)" : "Dư nợ cuối kỳ (cần trả)",
                        value: mfmt(-closedDebtAtCutoff, hideAmounts),
                        color: creditStatusAtCutoff.lastClosed.overdue ? T.rust : undefined,
                      }]
                    : []),
                  ...(openDebtAtCutoff !== 0 ? [{ label: "Phát sinh kỳ này (chưa chốt)", value: mfmt(-openDebtAtCutoff, hideAmounts) }] : []),
                ]
              : null
          }
        />
        {walletBalances && (
          <>
            <KpiCard icon={Banknote} label="Tiền mặt hiện có" value={mfmt(walletBalances.cash, hideAmounts)} accent={walletBalances.cash < 0 ? T.rust : T.olive} />
            <KpiCard icon={Landmark} label="Tiền trong tài khoản" value={mfmt(walletBalances.bank, hideAmounts)} accent={walletBalances.bank < 0 ? T.rust : T.green} />
          </>
        )}
        {hasCredit && (
          <>
            <KpiCard
              icon={TrendingUp}
              label="Phát sinh kỳ này (chưa chốt)"
              value={mfmt(creditStatus.current.spendThisCycle, hideAmounts)}
              accent={T.sage}
              breakdown={[
                { label: "Chốt sao kê", value: `${formatDateVN(creditStatus.current.closingDate)} (${creditCloseDays <= 0 ? "hôm nay" : `còn ${creditCloseDays} ngày`})` },
                { label: "Hạn thanh toán (dự kiến)", value: formatDateVN(creditCurrentDueDate) },
              ]}
            />
            <KpiCard
              icon={CreditCard}
              label="Hạn mức còn lại"
              value={creditStatus.current.limit != null ? mfmt(creditStatus.current.available, hideAmounts) : "Không giới hạn"}
              accent={creditStatus.current.limit != null && creditStatus.current.available < 0 ? T.rust : T.sage}
            />
          </>
        )}
      </div>

      <div className="rounded-2xl bg-white p-4">
        <h3 className="text-sm font-medium mb-2" style={{ color: T.ink }}>Thu / chi theo ngày</h3>
        {byDay.length === 0 ? (
          <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu tháng này.</p>
        ) : mobile ? (
          <>
            {/* chú thích màu đặt cố định bên ngoài vùng cuộn ngang — vì <Legend> của Recharts sẽ
                canh giữa theo TOÀN BỘ chiều rộng biểu đồ (gồm cả phần đã cuộn qua), nên mặc định
                cuộn về bên phải sẽ làm nó bị khuất khỏi màn hình */}
            <div className="flex items-center gap-4 mb-2">
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.green }} /> Thu nhập
              </span>
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.olive }} /> Chi tiêu
              </span>
            </div>
            <div ref={dayChartScrollRef} style={{ width: "100%", height: chartUI.chartHeight, overflowX: "auto" }}>
              <BarChart
                data={byDay}
                width={dayChartWidth}
                height={chartUI.chartHeight}
                margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="day" tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} />
                <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Bar dataKey="thu" name="Thu nhập" fill={CT.green} radius={[4, 4, 0, 0]} />
                <Bar dataKey="chi" name="Chi tiêu" fill={CT.olive} radius={[4, 4, 0, 0]} />
              </BarChart>
            </div>
          </>
        ) : (
          <div style={{ width: "100%", height: chartUI.chartHeight }}>
            <ResponsiveContainer>
              <BarChart data={byDay} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="day" tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} />
                <YAxis width={44} tick={{ fontSize: chartUI.axisFont, fill: CT.muted }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Legend wrapperStyle={{ fontSize: chartUI.legendFont, color: CT.muted }} />
                <Bar dataKey="thu" name="Thu nhập" fill={CT.green} radius={[4, 4, 0, 0]} />
                <Bar dataKey="chi" name="Chi tiêu" fill={CT.olive} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={`grid gap-4 ${mobile ? "grid-cols-1" : "grid-cols-2"}`}>
        <div className="rounded-2xl bg-white p-4" ref={pieCardRef}>
          <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Phân bổ dòng tiền ra theo danh mục</h3>
            <span
              className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
              style={{
                color: unallocatedBudget < 0 ? T.rust : T.green,
                background: unallocatedBudget < 0 ? T.rustSoft : T.greenSoft,
              }}
            >
              {unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}:
              <span className="font-semibold">{mfmt(Math.abs(unallocatedBudget), hideAmounts)}</span>
            </span>
          </div>
          {byCategory.length === 0 ? (
            <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa có dữ liệu dòng tiền tháng này.</p>
          ) : (
            <>
              <div style={{ width: "100%", height: chartUI.pieHeight }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={byCategory}
                      dataKey="value"
                      nameKey="name"
                      startAngle={90}
                      endAngle={-270}
                      innerRadius={55}
                      outerRadius={80}
                      paddingAngle={2}
                      label={(props) => {
                        const { cx, cy, outerRadius: r, index } = props;
                        const positions = buildPieLabelPositions(byCategory, cx, cy, r);
                        const item = positions[index];
                        if (!item) return null;
                        const isRight = item.side === "right";
                        const bendX = isRight ? item.x - 8 : item.x + 8;
                        return (
                          <g>
                            <polyline
                              points={`${item.anchorX},${item.anchorY} ${item.elbowX},${item.elbowY} ${bendX},${item.y} ${item.x},${item.y}`}
                              fill="none"
                              stroke={item.color}
                              strokeWidth={1}
                            />
                            <text
                              x={item.x + (isRight ? 4 : -4)}
                              y={item.y}
                              textAnchor={isRight ? "start" : "end"}
                              dominantBaseline="central"
                              fontSize={chartUI.pctFont}
                              fill={CT.muted}
                            >
                              {`${item.pct}%`}
                            </text>
                          </g>
                        );
                      }}
                      labelLine={false}
                    >
                      {byCategory.map((entry, i) => (<Cell key={i} fill={entry.color} />))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name, props) => [`${mfmt(value, hideAmounts)} • ${props.payload.pct}%`, props.payload.name]}
                      contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }}
                      itemStyle={{ color: T.ink }}
                      labelStyle={{ color: T.muted }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className={`grid gap-x-6 gap-y-2 mt-3 pt-3 ${mobile ? "grid-cols-1" : "grid-cols-2"}`} style={{ borderTop: `1px solid ${T.border}` }}>
                {byCategory.map((c, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                    <span className="truncate" style={{ color: T.ink }}>{c.name}</span>
                    <span className="ml-auto pl-2 shrink-0 tabular-nums" style={{ color: T.muted }}>{mfmt(c.value, hideAmounts)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        <div
          className="rounded-2xl bg-white p-4 flex flex-col"
          style={pieCardHeight ? { height: pieCardHeight } : undefined}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium" style={{ color: T.ink }}>Xếp hạng danh mục chi tiêu</h3>
            {byCategoryDrill.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setExpandedRankCats((prev) =>
                    prev.size === byCategoryDrill.length ? new Set() : new Set(byCategoryDrill.map((c) => c.name))
                  )
                }
                className="text-xs font-medium shrink-0"
                style={{ color: T.sage }}
              >
                {expandedRankCats.size === byCategoryDrill.length ? "Thu gọn tất cả" : "Mở rộng tất cả"}
              </button>
            )}
          </div>
          <div
            className="flex flex-col gap-4 overflow-y-auto pr-1 flex-1"
            style={{ minHeight: 0, justifyContent: byCategoryDrill.length > 0 ? "flex-start" : "flex-start" }}
          >
            {byCategoryDrill.map((c) => {
              const pct = totalExpense ? Math.round((c.value / totalExpense) * 100) : 0;
              const isOpen = expandedRankCats.has(c.name);
              return (
                <div key={c.name}>
                  <button type="button" onClick={() => toggleRankCat(c.name)} className="w-full text-left">
                    <div className="flex items-center gap-2 mb-1.5">
                      {isOpen ? <ChevronDown size={13} style={{ color: T.muted, flexShrink: 0 }} /> : <ChevronRight size={13} style={{ color: T.muted, flexShrink: 0 }} />}
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                      <span className="text-sm flex-1 truncate font-medium" style={{ color: T.ink }}>{c.name}</span>
                      <span className="text-xs font-medium shrink-0" style={{ color: T.muted }}>{pct}%</span>
                      <span className="text-sm font-medium shrink-0" style={{ color: T.ink }}>{mfmt(c.value, hideAmounts)}</span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ background: T.page }}>
                      <div className="h-full rounded-full" style={{ width: `${pct}%`, background: c.color }} />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="mt-3 pl-4 space-y-3" style={{ borderLeft: `2px solid ${T.border}` }}>
                      {c.subs.map((s) => {
                        const subPct = c.value ? Math.round((s.value / c.value) * 100) : 0;
                        return (
                          <div key={s.name} className="pl-3">
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="text-xs flex-1 truncate" style={{ color: T.muted }}>{s.name}</span>
                              <span className="text-xs font-medium shrink-0" style={{ color: T.ink }}>{mfmt(s.value, hideAmounts)}</span>
                            </div>
                            <div className="h-1.5 rounded-full overflow-hidden" style={{ background: T.page }}>
                              <div className="h-full rounded-full" style={{ width: `${subPct}%`, background: c.color, opacity: 0.55 }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
            {byCategoryDrill.length === 0 && <p className="text-sm" style={{ color: T.muted }}>Chưa có dữ liệu.</p>}
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-white p-4">
        <div className="flex items-center justify-between mb-2 flex-wrap gap-2">
          <h3 className="text-sm font-medium" style={{ color: T.ink }}>Ngân sách so với thực chi — {monthLabel(month)}</h3>
          <span
            className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
            style={{
              color: unallocatedBudget < 0 ? T.rust : T.green,
              background: unallocatedBudget < 0 ? T.rustSoft : T.greenSoft,
            }}
          >
            {unallocatedBudget < 0 ? "Ngân sách vượt thu nhập" : "Chưa phân bổ"}:
            <span className="font-semibold">{mfmt(Math.abs(unallocatedBudget), hideAmounts)}</span>
          </span>
        </div>
        {budgetVsActual.length === 0 ? (
          <p className="text-sm py-10 text-center" style={{ color: T.muted }}>Chưa đặt hạn mức ngân sách cho danh mục nào trong tháng này.</p>
        ) : mobile ? (
          <>
            {/* Chú thích màu đặt CỐ ĐỊNH bên ngoài vùng cuộn ngang — vì <Legend> của Recharts sẽ
                canh giữa theo TOÀN BỘ chiều rộng biểu đồ (gồm cả phần đã cuộn qua), nên nếu để
                bên trong nó sẽ bị khuất khỏi màn hình. */}
            <div className="flex items-center gap-4 mb-2">
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.sage }} /> Hạn mức
              </span>
              <span className="flex items-center gap-1.5 text-xs" style={{ color: T.muted }}>
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: T.rust }} /> Đã chi
              </span>
            </div>
            <div style={{ width: "100%", height: chartUI.chartHeight, overflowX: "auto" }}>
              <BarChart
                data={budgetVsActual}
                width={budgetChartWidth}
                height={chartUI.chartHeight}
                margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="name" tick={{ fontSize: chartUI.categoryAxisFont, fill: CT.muted }} interval={0} angle={chartUI.xAngle} textAnchor="end" height={chartUI.xHeight} />
                <YAxis width={44} domain={[0, budgetChartMax]} tick={{ fontSize: chartUI.axisFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Bar dataKey="Hạn mức" fill={CT.sage} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Hạn mức" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
                <Bar dataKey="Đã chi" fill={CT.rust} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Đã chi" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.rust, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
              </BarChart>
            </div>
          </>
        ) : (
          <div style={{ width: "100%", height: chartUI.chartHeight }}>
            <ResponsiveContainer>
              <BarChart data={budgetVsActual} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={CT.border} />
                <XAxis dataKey="name" tick={{ fontSize: chartUI.categoryAxisFont, fill: CT.muted }} interval={0} angle={chartUI.xAngle} textAnchor="end" height={chartUI.xHeight} />
                <YAxis width={44} domain={[0, budgetChartMax]} tick={{ fontSize: chartUI.axisFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} tickFormatter={(v) => mShort(v, hideAmounts)} />
                <Tooltip formatter={(v) => mfmt(v, hideAmounts)} contentStyle={{ background: T.card, border: `1px solid ${T.border}`, borderRadius: 8, color: T.ink }} itemStyle={{ color: T.ink }} labelStyle={{ color: T.muted }} />
                <Legend wrapperStyle={{ fontSize: chartUI.legendFont, color: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                <Bar dataKey="Hạn mức" fill={CT.sage} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Hạn mức" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.muted, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
                <Bar dataKey="Đã chi" fill={CT.rust} radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="Đã chi" position="top" formatter={(v) => mShort(v, hideAmounts)} style={{ fontSize: chartUI.labelFont, fill: CT.rust, fontFamily: "'Inter', system-ui, sans-serif" }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <WeekdaySpendingCard transactions={transactions} categories={categories} month={month} hideAmounts={hideAmounts} viewMode={mobile ? "app" : "web"} theme={theme} />
    </div>
  );
}
