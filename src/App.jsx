import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { LayoutGrid, GitBranch, NotebookPen, Target, CreditCard, Users, Loader2, Sun, Moon, LogOut } from "lucide-react";
import { THIS_MONTH, todayISO, monthEnd, prevMonthOf } from "./lib/date.js";
import { detectDevice, THEME_STORAGE_KEY, SESSION_LOGIN_AT_KEY, SESSION_MAX_AGE_MS, isRealMobileDevice } from "./lib/constants.js";
import { supabase, IS_DEV } from "./lib/supabase.js";
import { mapCategoriesFromRows, mapTransactionRow, mapBudgetsFromRows, mapWalletTransferRow, mapBudgetTransferRow, mapCreditLedgerRow } from "./lib/mappers.js";
import { computeCreditDebt, planCreditPayment, buildCreditPaymentNote, parseCreditPaymentNote } from "./lib/credit.js";
import { computeCumulativeUnallocated, computeCumulativeBalanceUpTo } from "./lib/budget.js";
import { T } from "./lib/theme.js";
import { FontImport } from "./components/FontImport.jsx";
import { AuthScreen } from "./components/AuthScreen.jsx";
import { OverviewTab } from "./tabs/OverviewTab.jsx";
import { CashFlowTab } from "./tabs/CashFlowTab.jsx";
import { BudgetTab } from "./tabs/BudgetTab.jsx";
import { EntryTab } from "./tabs/EntryTab.jsx";
import { CreditCardTab } from "./tabs/CreditCardTab.jsx";
import { UsersTab } from "./tabs/UsersTab.jsx";
import { IconViewToggle, Greeting, MonthPicker, AmountVisibilityToggle } from "./components/common.jsx";
import { Sidebar } from "./components/Sidebar.jsx";

// ---------- App ----------
export default function App() {
  const [month, setMonth] = useState(THIS_MONTH);
  const [transactions, setTransactions] = useState([]);
  const [categories, setCategories] = useState({ income: [], expense: [] });
  const [budgets, setBudgets] = useState({});
  const [walletTransfers, setWalletTransfers] = useState([]);
  const [budgetTransfers, setBudgetTransfers] = useState([]);
  // Cài đặt thẻ tín dụng — luôn có giá trị mặc định hợp lý (chốt ngày 16, ân hạn 25 ngày, hạn
  // mức để trống = chưa giới hạn) ngay cả khi người dùng chưa lưu gì vào Supabase lần nào, để
  // thẻ "Thẻ tín dụng" ở Tổng quan không bao giờ hiện trống trơn.
  const [creditCardSettings, setCreditCardSettings] = useState({ limit: null, closingDay: 16, graceDays: 25 });
  // Sổ cái riêng của thẻ tín dụng (fin_credit_card_ledger) — trả nợ / hoàn tiền / điều chỉnh.
  const [creditLedger, setCreditLedger] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [tab, setTab] = useState("overview");
  const [viewMode, setViewMode] = useState(() => detectDevice());
  const [hideAmounts, setHideAmounts] = useState(false);

  // ---------- Giao diện Sáng / Tối ----------
  // Lưu ý: KHÔNG dùng React state để vẽ màu (xem object T bên dưới — T.xxx giờ là "var(--stc-xxx)"),
  // mà chỉ dùng state này để gắn/gỡ class "dark" lên thẻ <html>. Trình duyệt tự đổi toàn bộ màu
  // ngay khi class đổi, không cần re-render — đúng cơ chế app "Nhật Ký Giao Dịch" đang dùng.
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_STORAGE_KEY) || "light");
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    localStorage.setItem(THEME_STORAGE_KEY, theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#181715" : "#C96442");
  }, [theme]);
  const toggleTheme = () => setTheme((p) => (p === "light" ? "dark" : "light"));

  const manualOverride = useRef(false);

  useEffect(() => {
    const onResize = () => { if (!manualOverride.current) setViewMode(detectDevice()); };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const handleViewChange = (v) => { manualOverride.current = true; setViewMode(v); };

  // ---------- Đăng nhập / phiên đăng nhập (24h) ----------
  const [session, setSession] = useState(null);
  const [authReady, setAuthReady] = useState(false); // đã xác định xong có phiên hay không
  const [authScreenMode, setAuthScreenMode] = useState("login"); // ép về "reset" khi có link đặt lại mật khẩu

  // ---- Profile của chính người đang đăng nhập (để biết có phải admin không) ----
  const [myProfile, setMyProfile] = useState(null);
  const isAdmin = myProfile?.role === "admin";
  const hasCredit = !!myProfile?.credit_card_enabled; // quyền thẻ tín dụng, admin cấp ở tab Người dùng
  const fetchMyProfile = useCallback(async (uid) => {
    if (!supabase || !uid) { setMyProfile(null); return; }
    const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).single();
    if (!error) setMyProfile(data);
  }, []);

  useEffect(() => { if (!hasCredit && tab === "credit") setTab("overview"); }, [hasCredit, tab]);

  // Nếu mốc "đăng nhập lúc" đã lưu quá 24 giờ -> tự đăng xuất, buộc nhập lại thông tin.
  const enforceSessionExpiry = useCallback((sess) => {
    if (!sess) return sess;
    const loginAt = Number(localStorage.getItem(SESSION_LOGIN_AT_KEY) || 0);
    if (!loginAt) {
      // Phiên có sẵn nhưng chưa từng ghi mốc thời gian (VD: vừa bật tính năng này) -> ghi nhận từ bây giờ.
      localStorage.setItem(SESSION_LOGIN_AT_KEY, String(Date.now()));
      return sess;
    }
    if (Date.now() - loginAt > SESSION_MAX_AGE_MS) {
      localStorage.removeItem(SESSION_LOGIN_AT_KEY);
      supabase.auth.signOut();
      return null;
    }
    return sess;
  }, []);

  useEffect(() => {
    if (!supabase) { setAuthReady(true); return; }
    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(enforceSessionExpiry(data.session));
      setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (event === "SIGNED_IN") localStorage.setItem(SESSION_LOGIN_AT_KEY, String(Date.now()));
      if (event === "SIGNED_OUT") localStorage.removeItem(SESSION_LOGIN_AT_KEY);
      if (event === "PASSWORD_RECOVERY") setAuthScreenMode("reset");
      setSession(newSession);
      setAuthReady(true);
    });
    // Kiểm tra định kỳ để tự đăng xuất đúng lúc 24h trôi qua, kể cả khi người dùng cứ để app
    // mở liên tục trên màn hình mà không thao tác gì (không đợi tới lần load trang tiếp theo).
    const interval = setInterval(() => {
      setSession((cur) => (cur ? enforceSessionExpiry(cur) : cur));
    }, 5 * 60 * 1000);
    return () => { mounted = false; listener?.subscription?.unsubscribe?.(); clearInterval(interval); };
  }, [enforceSessionExpiry]);

  const handleLogout = async () => {
    localStorage.removeItem(SESSION_LOGIN_AT_KEY);
    await supabase.auth.signOut();
  };

  // Đọc TOÀN BỘ dữ liệu thật từ Supabase (4 bảng: fin_categories, fin_subcategories,
  // fin_transactions, fin_budgets) và ghép lại thành state dùng cho UI.
  const fetchAll = useCallback(async () => {
    if (!supabase) {
      setLoadError("Chưa cấu hình Supabase: thiếu VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY trong biến môi trường.");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError(null);

    const [catRes, subRes, txRes, budgetRes, transferRes, budgetTransferRes] = await Promise.all([
      supabase.from("fin_categories").select("*"),
      supabase.from("fin_subcategories").select("*"),
      supabase.from("fin_transactions").select("*").order("date", { ascending: false }),
      supabase.from("fin_budgets").select("*"),
      supabase.from("fin_wallet_transfers").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("fin_budget_transfers").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
    ]);
    const err = catRes.error || subRes.error || txRes.error || budgetRes.error || transferRes.error || budgetTransferRes.error;
    if (err) {
      setLoadError(err.message);
      setLoading(false);
      return;
    }
    setCategories(mapCategoriesFromRows(catRes.data, subRes.data));
    setTransactions((txRes.data || []).map(mapTransactionRow));
    setBudgets(mapBudgetsFromRows(budgetRes.data));
    setWalletTransfers((transferRes.data || []).map(mapWalletTransferRow));
    setBudgetTransfers((budgetTransferRes.data || []).map(mapBudgetTransferRow));
    setLoading(false);

    // Cài đặt thẻ tín dụng: tải RIÊNG, KHÔNG gộp vào khối Promise.all/err ở trên — vì bảng
    // fin_credit_card_settings là bảng MỚI, người dùng cần tự chạy SQL tạo bảng này trước khi
    // dùng được tính năng thẻ tín dụng. Nếu gộp chung, lúc bảng chưa tồn tại (lỗi "relation does
    // not exist") sẽ làm SẬP toàn bộ màn hình chỉ vì tính năng phụ này chưa được thiết lập —
    // thay vào đó, lỗi ở đây chỉ bị bỏ qua lặng lẽ, giữ nguyên giá trị mặc định.
    const settingsRes = await supabase.from("fin_credit_card_settings").select("*").maybeSingle();
    if (!settingsRes.error && settingsRes.data) {
      setCreditCardSettings({
        limit: settingsRes.data.credit_limit == null ? null : Number(settingsRes.data.credit_limit),
        closingDay: settingsRes.data.closing_day,
        graceDays: settingsRes.data.grace_days,
      });
    }

    // Sổ cái thẻ tín dụng: cũng là bảng MỚI (fin_credit_card_ledger) — tải riêng và bỏ qua lỗi
    // lặng lẽ như trên, với cùng lý do (người dùng cần tự chạy SQL tạo bảng trước).
    const ledgerRes = await supabase
      .from("fin_credit_card_ledger")
      .select("*")
      .order("date", { ascending: false })
      .order("created_at", { ascending: false });
    if (!ledgerRes.error) {
      setCreditLedger((ledgerRes.data || []).map(mapCreditLedgerRow));
    }
  }, []);

  useEffect(() => {
    if (session) {
      fetchAll();
      fetchMyProfile(session.user.id);
    } else {
      // Đã đăng xuất (hoặc chưa đăng nhập) -> xoá sạch dữ liệu đang giữ trên UI, tránh lộ dữ
      // liệu tài chính của phiên trước cho lần đăng nhập kế tiếp trên cùng thiết bị.
      setTransactions([]); setCategories({ income: [], expense: [] }); setBudgets({});
      setWalletTransfers([]); setBudgetTransfers([]); setLoading(false);
      setMyProfile(null);
      setCreditCardSettings({ limit: null, closingDay: 16, graceDays: 25 });
      setCreditLedger([]);
    }
  }, [session, fetchAll, fetchMyProfile]);

  /* ---------- handlers: mỗi hàm cập nhật UI ngay, rồi đồng bộ với Supabase ---------- */
  // Chuẩn hoá paymentMethod về đúng 1 trong 3 giá trị hợp lệ — phòng khi có giá trị lạ lọt vào.
  const normalizePM = (pm) => (pm === "cash" || pm === "credit" ? pm : "bank");
  // Kiểm tra hạn mức thẻ tín dụng tính theo DƯ NỢ LŨY KẾ THẬT tới hết ngày `date` (xem
  // computeCreditDebt — gồm cả sổ cái trả nợ/hoàn tiền/điều chỉnh, KHÔNG chỉ riêng kỳ sao kê
  // chứa `date` như bản cũ), có thể loại trừ 1 giao dịch theo id (dùng khi sửa, để không tự
  // cộng trùng chính giao dịch đang sửa).
  const creditDebtExcluding = (date, excludeId) => computeCreditDebt(transactions, creditLedger, date, excludeId);
  const addTransaction = async (record) => {
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu khoản ghi."); return; }
    const pm = normalizePM(record.paymentMethod);
    if (record.type === "expense") {
      if (pm === "credit") {
        if (creditCardSettings.limit != null && creditDebtExcluding(record.date, null) + record.amount > creditCardSettings.limit) {
          alert("Thẻ tín dụng không đủ hạn mức khả dụng để ghi khoản chi này.");
          return;
        }
      } else {
        const walletKey = pm; // "cash" hoặc "bank"
        if (record.amount > walletBalances[walletKey]) {
          alert(`${walletKey === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để ghi khoản chi này.`);
          return;
        }
      }
    }
    const { data, error } = await supabase
      .from("fin_transactions")
      .insert({
        type: record.type,
        date: record.date,
        category: record.category,
        subcategory: record.subcategory || null,
        amount: record.amount,
        payment_method: pm,
      })
      .select().single();
    if (error) { setLoadError(error.message); return; }
    setTransactions((prev) => [mapTransactionRow(data), ...prev]);
  };
  const updateTransaction = async (id, record) => {
    const pm = normalizePM(record.paymentMethod);
    const original = transactions.find((t) => t.id === id);
    if (record.type === "expense") {
      if (pm === "credit") {
        if (creditCardSettings.limit != null && creditDebtExcluding(record.date, id) + record.amount > creditCardSettings.limit) {
          alert("Thẻ tín dụng không đủ hạn mức khả dụng để lưu thay đổi này.");
          return;
        }
      } else {
        const walletKey = pm; // "cash" hoặc "bank"
        let available = walletBalances[walletKey];
        if (original && original.type === "expense" && original.paymentMethod === walletKey) {
          available += original.amount;
        }
        if (record.amount > available) {
          alert(`${walletKey === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để lưu thay đổi này.`);
          return;
        }
      }
    }
    setTransactions((prev) => prev.map((t) => (t.id === id ? { ...t, ...record } : t)));
    if (!supabase) return;
    const { error } = await supabase
      .from("fin_transactions")
      .update({
        type: record.type,
        date: record.date,
        category: record.category,
        subcategory: record.subcategory || null,
        amount: record.amount,
        payment_method: pm,
      })
      .eq("id", id);
    if (error) setLoadError(error.message);
  };
  const deleteTransaction = async (id) => {
    setTransactions((prev) => prev.filter((t) => t.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_transactions").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  // Chuyển đổi qua lại giữa tiền mặt và tài khoản ngân hàng (VD: rút tiền mặt từ ATM,
  // hoặc nộp tiền mặt vào tài khoản). Không làm thay đổi TỔNG số dư — chỉ tái phân bổ
  // giữa 2 "ví", nên không cần ghi thêm 1 khoản thu/chi nào cả.
  const addWalletTransfer = async ({ direction, amount, note }) => {
    if (!amount || amount <= 0) return;
    // Chặn chuyển đổi vượt quá số dư thực có của ví nguồn (không để ví nào bị âm).
    const sourceBalance = direction === "bank_to_cash" ? walletBalances.bank : walletBalances.cash;
    if (amount > sourceBalance) {
      alert("Ví nguồn không đủ tiền để thực hiện chuyển đổi này.");
      return;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu lượt chuyển đổi."); return; }
    const payload = { date: todayISO(), direction, amount, note: note || null };
    const { data, error } = await supabase.from("fin_wallet_transfers").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setWalletTransfers((prev) => [mapWalletTransferRow(data), ...prev]);
  };
  const deleteWalletTransfer = async (id) => {
    setWalletTransfers((prev) => prev.filter((w) => w.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_wallet_transfers").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  const addCategory = async (type, name) => {
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể thêm danh mục."); return; }
    const position = categories[type].length;
    const { data, error } = await supabase.from("fin_categories").insert({ type, name, position }).select().single();
    if (error) { setLoadError(error.message); return; }
    setCategories((prev) => ({ ...prev, [type]: [...prev[type], { id: data.id, name: data.name, subs: [] }] }));
  };
  const addIncomeCategory = (name) => addCategory("income", name);
  const addExpenseCategory = (name) => addCategory("expense", name);

  const addSubcategory = async (type, categoryName, subName) => {
    const cat = categories[type].find((c) => c.name === categoryName);
    if (!cat) return;
    setCategories((prev) => ({
      ...prev,
      [type]: prev[type].map((c) => (c.name === categoryName ? { ...c, subs: [...c.subs, subName] } : c)),
    }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_subcategories").insert({ category_id: cat.id, name: subName, position: cat.subs.length });
    if (error) setLoadError(error.message);
  };

  // Xoá hẳn 1 danh mục (kéo theo mọi "chi tiết" con của nó, nhờ ràng buộc "on delete cascade"
  // trong schema.sql) — chỉ xoá khỏi danh sách để chọn, KHÔNG đụng tới các khoản thu/chi đã
  // ghi trước đó (fin_transactions lưu tên bằng text, không phải khoá ngoại tới fin_categories).
  const deleteCategory = async (type, name) => {
    const cat = categories[type].find((c) => c.name === name);
    if (!cat) return;
    setCategories((prev) => ({ ...prev, [type]: prev[type].filter((c) => c.name !== name) }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_categories").delete().eq("id", cat.id);
    if (error) setLoadError(error.message);
  };

  // Xoá 1 "chi tiết" (subcategory) con trong 1 danh mục — cũng không đụng tới các khoản
  // thu/chi đã ghi trước đó.
  const deleteSubcategory = async (type, categoryName, subName) => {
    const cat = categories[type].find((c) => c.name === categoryName);
    if (!cat) return;
    setCategories((prev) => ({
      ...prev,
      [type]: prev[type].map((c) => (c.name === categoryName ? { ...c, subs: c.subs.filter((s) => s !== subName) } : c)),
    }));
    if (!supabase || !cat.id) return;
    const { error } = await supabase.from("fin_subcategories").delete().eq("category_id", cat.id).eq("name", subName);
    if (error) setLoadError(error.message);
  };

  // Cập nhật cài đặt thẻ tín dụng (hạn mức / ngày chốt sao kê / số ngày ân hạn) — đúng 1
  // dòng/người dùng, nên chỉ cần upsert theo khoá "user_id" (xem bảng fin_credit_card_settings).
  const upsertCreditCardSettings = async ({ limit, closingDay, graceDays }) => {
    setCreditCardSettings({ limit, closingDay, graceDays });
    if (!supabase) return;
    const { error } = await supabase
      .from("fin_credit_card_settings")
      .upsert({ credit_limit: limit, closing_day: closingDay, grace_days: graceDays }, { onConflict: "user_id" });
    if (error) setLoadError(error.message);
  };

  // Thêm 1 bản ghi vào SỔ CÁI thẻ tín dụng: "payment" (trả nợ, rút tiền thật từ cash/bank),
  // "cashback" (hoàn tiền, không đụng ví) hoặc "adjustment" (điều chỉnh tay, số tiền có dấu).
  // Đây KHÔNG phải là fin_transactions nên không tính vào bất kỳ ngân sách/danh mục nào — chỉ
  // ảnh hưởng tới dư nợ thẻ (xem computeCreditDebt) và, riêng với "payment", tới walletBalances.
  const addCreditLedgerEntry = async ({ type, date, amount, wallet, note }) => {
    if (!amount) return;
    if (type === "payment") {
      const sourceBalance = wallet === "cash" ? walletBalances.cash : walletBalances.bank;
      if (amount > sourceBalance) {
        alert(`${wallet === "cash" ? "Ví tiền mặt" : "Tài khoản ngân hàng"} không đủ số dư để trả nợ thẻ tín dụng số tiền này.`);
        return;
      }
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return; }
    const payload = { type, date, amount, wallet: type === "payment" ? wallet : null, note: note || null };
    const { data, error } = await supabase.from("fin_credit_card_ledger").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setCreditLedger((prev) => [mapCreditLedgerRow(data), ...prev]);
  };

  // ---------- THANH TOÁN thẻ tín dụng theo TỪNG GIAO DỊCH (panel "Chức năng thẻ") ----------
  // Người dùng chọn 1 hoặc nhiều khoản quẹt thẻ chưa trả hết rồi trả TOÀN BỘ hoặc MỘT PHẦN bằng
  // chuyển khoản. Mọi con số (tổng, tiền hoàn được trừ, số phải chuyển) lấy từ planCreditPayment —
  // cùng hàm màn hình dùng để hiển thị. Gồm 2 bước:
  //   1) Ghi 1 bản ghi "payment" vào sổ cái (wallet="bank") bằng SỐ TIỀN THẬT PHẢI CHUYỂN (tổng các
  //      khoản đã chọn TRỪ tiền hoàn khả dụng) — rút tiền thật khỏi tài khoản ngân hàng vào đúng ngày
  //      thanh toán. Ghi chú đính kèm id + SỐ TIỀN đã trả cho từng giao dịch để xoá/sửa bản ghi thì
  //      hoàn tác đúng số đã trả, kể cả khi chỉ trả một phần.
  //   2) Cộng dồn credit_paid_amount cho từng giao dịch theo đúng số tiền đã trả lần này. Giao dịch
  //      chỉ được coi là "đã thanh toán" (đổi nhãn sang Chuyển khoản, loại khỏi "cần thanh toán") khi
  //      credit_paid_amount >= amount — tức trả hết. Trả một phần thì vẫn còn nằm trong danh sách cần
  //      thanh toán với số tiền còn thiếu. KHÔNG đổi paymentMethod gốc nên tiền chỉ bị trừ đúng 1 lần
  //      (ở bước 1), không lùi về ngày giao dịch gốc.
  // Trả về true nếu thành công. Yêu cầu cột "credit_paid_amount" (numeric) trên fin_transactions.
  const payCreditTransactions = async ({ txAmounts, date, note }) => {
    const today = todayISO();
    const plan = planCreditPayment({
      transactions, ledger: creditLedger, settings: creditCardSettings, today, txAmounts,
      excludeEntryId: null, bankBalance: walletBalances.bank,
    });
    if (!plan.status || plan.selected.length === 0) return false;
    if (plan.transfer > plan.bankAvailable) {
      alert("Tài khoản ngân hàng không đủ số dư để thanh toán các giao dịch đã chọn.");
      return false;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const payload = {
      type: "payment", date: date || today, amount: plan.transfer, wallet: "bank",
      note: buildCreditPaymentNote(plan.selected, note, plan.refundUsed),
    };
    const { data: ledgerRow, error: ledgerErr } = await supabase.from("fin_credit_card_ledger").insert(payload).select().single();
    if (ledgerErr) { setLoadError(ledgerErr.message); return false; }
    setCreditLedger((prev) => [mapCreditLedgerRow(ledgerRow), ...prev]);

    // Mỗi giao dịch có thể nhận một số tiền trả khác nhau trong cùng 1 lần thanh toán này, nên phải
    // cập nhật credit_paid_amount riêng cho từng dòng (không thể gộp .update().in(...) như trước).
    const updates = plan.selected.map((t) => ({
      id: t.id,
      newAmount: (t.creditPaidAmount || 0) + t.payAmount,
    }));
    const results = await Promise.all(
      updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
    );
    const firstErr = results.find((r) => r.error)?.error;
    if (firstErr) {
      // Bản ghi "payment" ở trên đã lưu thành công (dư nợ đã giảm) — lỗi ở đây chỉ ảnh hưởng tới
      // việc đổi NHÃN hiển thị, nên báo riêng, không rollback bước 1.
      setLoadError(`Đã ghi nhận thanh toán, nhưng chưa đổi được trạng thái hiển thị ở Nhật ký giao dịch: ${firstErr.message}`);
    } else {
      const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
      setTransactions((prev) => prev.map((t) => {
        if (!byId.has(String(t.id))) return t;
        const newAmount = byId.get(String(t.id));
        return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
      }));
    }
    return true;
  };

  // SỬA 1 bản ghi thanh toán (đổi ngày / ghi chú / các giao dịch & số tiền được trả). Số tiền chuyển
  // khoản và tiền hoàn được trừ được TÍNH LẠI từ đầu như thể bản ghi cũ chưa tồn tại (excludeEntryId),
  // rồi ghi lại ĐÚNG SỐ credit_paid_amount cuối cùng (= phần các bản ghi khác đã trả + phần bản ghi
  // này trả sau khi sửa) cho mọi giao dịch từng liên quan tới bản ghi cũ hoặc bản ghi mới.
  const updateCreditPayment = async ({ entryId, txAmounts, date, note }) => {
    const entry = creditLedger.find((e) => e.id === entryId);
    if (!entry || entry.type !== "payment") return false;
    const today = todayISO();
    const plan = planCreditPayment({
      transactions, ledger: creditLedger, settings: creditCardSettings, today, txAmounts,
      excludeEntryId: entryId, bankBalance: walletBalances.bank,
    });
    if (!plan.status || plan.selected.length === 0) return false;
    if (plan.transfer > plan.bankAvailable) {
      alert("Tài khoản ngân hàng không đủ số dư để cập nhật thanh toán này.");
      return false;
    }
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const patch = {
      date: date || entry.date, amount: plan.transfer,
      note: buildCreditPaymentNote(plan.selected, note, plan.refundUsed),
    };
    const { data: row, error } = await supabase.from("fin_credit_card_ledger").update(patch).eq("id", entryId).select().single();
    if (error) { setLoadError(error.message); return false; }
    setCreditLedger((prev) => prev.map((e) => (e.id === entryId ? mapCreditLedgerRow(row) : e)));

    // plan.selected đã được tính trên "baseline" (= trạng thái như thể bản ghi cũ chưa tồn tại), nên
    // baseline của mỗi giao dịch = t.creditPaidAmount (đã loại phần đóng góp cũ của entry này, do
    // planCreditPayment/excludeEntryId xử lý) và số cuối = baseline + payAmount mới.
    const newSelById = new Map(plan.selected.map((t) => [String(t.id), (t.creditPaidAmount || 0) + t.payAmount]));
    // Những giao dịch bản ghi cũ từng ảnh hưởng nhưng không còn trong lựa chọn mới: trả về baseline
    // (không còn phần đóng góp nào từ bản ghi này) — tức là bỏ hẳn phần tiền trả cho giao dịch đó.
    const oldSet = new Set(plan.oldAmounts.map((e) => String(e.id)));
    const toRevert = transactions.filter((t) => oldSet.has(String(t.id)) && !newSelById.has(String(t.id)));
    const oldById = new Map(plan.oldAmounts.map((e) => [String(e.id), e.amount]));
    const revertFinal = new Map(toRevert.map((t) => {
      const raw = oldById.get(String(t.id));
      const contributed = raw == null ? t.amount : raw;
      return [String(t.id), Math.max(0, (t.creditPaidAmount || 0) - contributed)];
    }));

    const updates = [
      ...Array.from(newSelById.entries()).map(([id, newAmount]) => ({ id, newAmount })),
      ...Array.from(revertFinal.entries()).map(([id, newAmount]) => ({ id, newAmount })),
    ];
    let flagErr = null;
    if (updates.length > 0) {
      const results = await Promise.all(
        updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
      );
      flagErr = results.find((r) => r.error)?.error || null;
    }
    if (flagErr) {
      setLoadError(`Đã cập nhật bản ghi thanh toán, nhưng chưa đổi được trạng thái hiển thị ở Nhật ký giao dịch: ${flagErr.message}`);
    } else {
      const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
      setTransactions((prev) => prev.map((t) => {
        if (!byId.has(String(t.id))) return t;
        const newAmount = byId.get(String(t.id));
        return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
      }));
    }
    return true;
  };

  // SỬA 1 bản ghi hoàn tiền (đổi ngày / số tiền / ghi chú). Ngày hoàn tiền quyết định nó thuộc kỳ
  // sao kê nào nên cũng quyết định lúc nào nó được trừ vào dư nợ cuối kỳ (xem getCreditCardStatus).
  const updateCreditLedgerEntry = async (id, { date, amount, note }) => {
    const entry = creditLedger.find((e) => e.id === id);
    if (!entry || entry.type !== "cashback" || !amount || !date) return false;
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu bản ghi này."); return false; }
    const { data: row, error } = await supabase
      .from("fin_credit_card_ledger")
      .update({ date, amount, note: note || null })
      .eq("id", id)
      .select()
      .single();
    if (error) { setLoadError(error.message); return false; }
    setCreditLedger((prev) => prev.map((e) => (e.id === id ? mapCreditLedgerRow(row) : e)));
    return true;
  };

  // Xoá 1 bản ghi sổ cái. Nếu là bản ghi THANH TOÁN theo giao dịch (có ⟦id:số tiền…⟧ trong ghi
  // chú) thì phải HOÀN LẠI ĐÚNG số tiền bản ghi này đã trả cho từng giao dịch — không reset thẳng
  // về 0, vì giao dịch đó có thể đã/đang được trả thêm một phần từ (các) bản ghi KHÁC nữa.
  const deleteCreditLedgerEntry = async (id) => {
    const entry = creditLedger.find((e) => e.id === id);
    const paidAmounts = entry && entry.type === "payment" ? parseCreditPaymentNote(entry.note).txAmounts : [];
    setCreditLedger((prev) => prev.filter((e) => e.id !== id));
    if (!supabase) return;
    const { error } = await supabase.from("fin_credit_card_ledger").delete().eq("id", id);
    if (error) { setLoadError(error.message); return; }
    if (paidAmounts.length > 0) {
      const updates = paidAmounts.map(({ id: txId, amount: raw }) => {
        const tx = transactions.find((t) => String(t.id) === String(txId));
        const contributed = raw == null ? (tx ? tx.amount : 0) : raw;
        const newAmount = Math.max(0, (tx ? tx.creditPaidAmount || 0 : 0) - contributed);
        return { id: txId, newAmount };
      });
      const results = await Promise.all(
        updates.map((u) => supabase.from("fin_transactions").update({ credit_paid_amount: u.newAmount }).eq("id", u.id))
      );
      const firstErr = results.find((r) => r.error)?.error;
      if (firstErr) {
        setLoadError(`Đã xoá bản ghi thanh toán, nhưng chưa trả được trạng thái các giao dịch về "chưa thanh toán": ${firstErr.message}`);
      } else {
        const byId = new Map(updates.map((u) => [String(u.id), u.newAmount]));
        setTransactions((prev) => prev.map((t) => {
          if (!byId.has(String(t.id))) return t;
          const newAmount = byId.get(String(t.id));
          return { ...t, creditPaidAmount: newAmount, creditPaid: t.amount > 0 && newAmount >= t.amount };
        }));
      }
    }
  };

  const upsertBudget = async (budgetMonth, category, amount) => {
    setBudgets((prev) => {
      const cur = prev[budgetMonth] || { total: null, categories: {} };
      return { ...prev, [budgetMonth]: { ...cur, categories: { ...cur.categories, [category]: amount } } };
    });
    if (!supabase) return;
    const { error } = await supabase.from("fin_budgets").upsert({ month: budgetMonth, category, amount }, { onConflict: "user_id,month,category" });
    if (error) setLoadError(error.message);
  };
  const deleteBudget = async (budgetMonth, category) => {
    setBudgets((prev) => {
      const cur = prev[budgetMonth] || { total: null, categories: {} };
      const nextCats = { ...cur.categories };
      delete nextCats[category];
      return { ...prev, [budgetMonth]: { ...cur, categories: nextCats } };
    });
    if (!supabase) return;
    const { error } = await supabase.from("fin_budgets").delete().eq("month", budgetMonth).eq("category", category);
    if (error) setLoadError(error.message);
  };

  // Chuyển ngân sách qua lại giữa 2 danh mục trong CÙNG một tháng (VD: dời phần hạn mức còn
  // dư của "Mua sắm" sang "Di chuyển") — cập nhật cả 2 dòng ngân sách, đồng thời ghi lại 1
  // dòng lịch sử vào fin_budget_transfers để hiển thị ở "Lịch sử chuyển ngân sách".
  const transferBudget = async (budgetMonth, fromCategory, toCategory, amount) => {
    if (!amount || amount <= 0) return;
    const cur = budgets[budgetMonth] || { total: null, categories: {} };
    const newFromBudget = (cur.categories[fromCategory] || 0) - amount;
    const newToBudget = (cur.categories[toCategory] || 0) + amount;
    await upsertBudget(budgetMonth, fromCategory, newFromBudget);
    await upsertBudget(budgetMonth, toCategory, newToBudget);
    if (!supabase) { setLoadError("Chưa cấu hình Supabase — không thể lưu lịch sử chuyển ngân sách."); return; }
    const payload = { month: budgetMonth, date: todayISO(), from_category: fromCategory, to_category: toCategory, amount };
    const { data, error } = await supabase.from("fin_budget_transfers").insert(payload).select().single();
    if (error) { setLoadError(error.message); return; }
    setBudgetTransfers((prev) => [mapBudgetTransferRow(data), ...prev]);
  };

  // Xoá 1 dòng lịch sử chuyển ngân sách = HOÀN TÁC lượt chuyển đó: cộng lại đúng số tiền cho
  // danh mục nguồn, trừ lại cho danh mục đích. Nếu danh mục đích đã bị giảm xuống dưới số này
  // (do có chỉnh sửa khác sau đó), chặn ở 0 để không vi phạm ràng buộc "amount >= 0".
  const deleteBudgetTransferRecord = async (id) => {
    const record = budgetTransfers.find((t) => t.id === id);
    setBudgetTransfers((prev) => prev.filter((t) => t.id !== id));
    if (record) {
      const cur = budgets[record.month] || { total: null, categories: {} };
      const restoredFrom = (cur.categories[record.from] || 0) + record.amount;
      const restoredTo = Math.max((cur.categories[record.to] || 0) - record.amount, 0);
      await upsertBudget(record.month, record.from, restoredFrom);
      await upsertBudget(record.month, record.to, restoredTo);
    }
    if (!supabase) return;
    const { error } = await supabase.from("fin_budget_transfers").delete().eq("id", id);
    if (error) setLoadError(error.message);
  };

  const tabs = [
    { id: "overview", label: "Tổng quan", shortLabel: "Tổng quan", icon: LayoutGrid },
    { id: "flow", label: "Trực quan dòng tiền", shortLabel: "Dòng tiền", icon: GitBranch },
    { id: "entry", label: "Ghi chép thu chi", shortLabel: "Ghi chép", icon: NotebookPen },
    { id: "budget", label: "Lập ngân sách", shortLabel: "Ngân sách", icon: Target },
    ...(hasCredit ? [{ id: "credit", label: "Thẻ tín dụng", shortLabel: "Thẻ TD", icon: CreditCard }] : []),
    ...(isAdmin ? [{ id: "users", label: "Người dùng", shortLabel: "Người dùng", icon: Users }] : []),
  ];
  const currentTabLabel = tabs.find((t) => t.id === tab)?.label;
  const txCountThisMonth = transactions.filter((t) => t.date.startsWith(month)).length;

  // Số dư tiền mặt / tài khoản ngân hàng — tính LŨY KẾ từ trước tới nay (không giới hạn
  // theo tháng đang lọc), vì đây là số dư thực tế đang có trong ví/tài khoản, giống hệt
  // cách một cuốn sổ quỹ thật hoạt động. Tổng 2 số này luôn khớp đúng bằng tổng số dư
  // (tổng thu - tổng chi) tính từ trước đến nay — các lượt "chuyển đổi" chỉ tái phân bổ
  // giữa 2 ví, không làm thay đổi tổng số dư.
  // LƯU Ý: giao dịch "paymentMethod === credit" (thẻ tín dụng) KHÔNG được tính vào đây — quẹt
  // thẻ tín dụng không rút tiền thật ra khỏi tiền mặt/tài khoản ngay lúc đó (không có cơ chế
  // "thanh toán thẻ" trong app này, người dùng tự trả tiền thật cho ngân hàng ở NGOÀI app), nên
  // phải cộng dồn cash/bank TƯỜNG MINH theo đúng paymentMethod của từng giao dịch (không còn
  // dùng mẹo "bank = total - cash" như trước, vì "total" giờ sẽ lẫn cả chi tiêu bằng thẻ).
  const walletBalances = useMemo(() => {
    let cash = 0;
    let bank = 0;
    transactions.forEach((t) => {
      if (t.paymentMethod === "credit") return; // thẻ tín dụng: xem getCreditCardStatus riêng
      const signed = t.type === "income" ? t.amount : -t.amount;
      if (t.paymentMethod === "cash") cash += signed; else bank += signed;
    });
    walletTransfers.forEach((w) => {
      if (w.direction === "cash_to_bank") { cash -= w.amount; bank += w.amount; }
      else { cash += w.amount; bank -= w.amount; }
    });
    // Trả nợ thẻ tín dụng (sổ cái fin_credit_card_ledger, type="payment") rút tiền THẬT ra khỏi
    // ví cash/bank — giống hệt một khoản chi, NHƯNG không phải là fin_transactions nên không
    // đụng tới ngân sách (xem khối comment "THẺ TÍN DỤNG" ở computeCreditDebt/getCreditCardStatus).
    creditLedger.forEach((e) => {
      if (e.type !== "payment") return;
      if (e.wallet === "cash") cash -= e.amount; else bank -= e.amount;
    });
    return { cash, bank, total: cash + bank };
  }, [transactions, walletTransfers, creditLedger]);

  // "Chưa phân bổ" LŨY KẾ (kiểu YNAB) tính tới hết tháng đang xem — dùng chung cho cả 3 tab
  // (Tổng quan, Trực quan dòng tiền, Lập ngân sách) để 3 nơi luôn khớp nhau tuyệt đối.
  // Xem giải thích công thức đầy đủ ở hàm computeCumulativeUnallocated phía đầu file.
  const cumulativeUnallocated = useMemo(
    () => computeCumulativeUnallocated(transactions, budgets, month, creditLedger),
    [transactions, budgets, month, creditLedger]
  );

  // Số dư còn lại từ CUỐI THÁNG TRƯỚC (carry-over) — dùng để cộng hiển thị vào "Tổng thu nhập
  // tháng" (KPI + tab Trực quan dòng tiền), cho thấy đúng tổng "nguồn tiền" đang sẵn có tính
  // đến hiện tại. Đây CHỈ LÀ CON SỐ HIỂN THỊ, suy ra từ các giao dịch đã có — hoàn toàn không
  // ghi thêm giao dịch nào và không làm thay đổi walletBalances/số dư ví thật.
  const carryOverBalance = useMemo(
    () => computeCumulativeBalanceUpTo(transactions, monthEnd(prevMonthOf(month))),
    [transactions, month]
  );

  // ---- Chặn toàn bộ nội dung tài chính lại phía sau màn hình đăng nhập ----
  // Chỉ khi có "session" (đã đăng nhập hợp lệ, còn hạn trong 24h) thì mới render dữ liệu — nhờ
  // vậy dữ liệu KHÔNG được yêu cầu / KHÔNG hiển thị nếu chưa đăng nhập, kể cả trong 1 nhịp render.
  if (!authReady) {
    return (
      <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <FontImport />
        <Loader2 size={22} className="animate-spin" style={{ color: T.muted }} />
      </div>
    );
  }
  if (!session) {
    return <AuthScreen initialMode={authScreenMode} />;
  }

  const statusBanner =
    loading || loadError ? (
      <div
        className="ff-sans"
        style={{
          padding: "8px 12px", borderRadius: 8, marginBottom: 14, fontSize: 12, fontWeight: 600,
          background: loadError ? T.rustSoft : T.greenSoft, color: loadError ? T.rust : T.green,
        }}
      >
        {loadError ? `Lỗi kết nối Supabase: ${loadError}` : "Đang tải dữ liệu từ Supabase..."}
      </div>
    ) : null;

  const content = (
    <>
      {statusBanner}
      {/* Giữ cả 4 tab luôn được mount sẵn, chỉ ẩn/hiện bằng CSS (display) thay vì mount/unmount
          mỗi lần chuyển tab. Trước đây mount/unmount liên tục khiến ResizeObserver đo chiều cao
          ở tab "Tổng quan" bị khởi tạo lại từ đầu mỗi lần quay lại tab đó, có lúc lỡ nhịp đo và
          hiện bảng xếp hạng dài tràn lan cho tới khi tải lại cả trang mới hết. */}
      <div style={{ display: tab === "overview" ? "block" : "none" }}>
        <OverviewTab transactions={transactions} month={month} budgets={budgets} categories={categories} hideAmounts={hideAmounts} viewMode={viewMode === "app" ? "app" : "web"} walletBalances={walletBalances} isActive={tab === "overview"} cumulativeUnallocated={cumulativeUnallocated} carryOverBalance={carryOverBalance} theme={theme} creditCardSettings={creditCardSettings} creditLedger={creditLedger} hasCredit={hasCredit} />
      </div>
      <div style={{ display: tab === "flow" ? "block" : "none" }}>
        <CashFlowTab transactions={transactions} month={month} budgets={budgets} viewMode={viewMode === "app" ? "app" : "web"} hideAmounts={hideAmounts} cumulativeUnallocated={cumulativeUnallocated} carryOverBalance={carryOverBalance} />
      </div>
      <div style={{ display: tab === "budget" ? "block" : "none" }}>
        <BudgetTab
          budgets={budgets} month={month} categories={categories} transactions={transactions} hideAmounts={hideAmounts}
          viewMode={viewMode === "app" ? "app" : "web"}
          onAddExpenseCategory={addExpenseCategory} onUpsertBudget={upsertBudget} onDeleteBudget={deleteBudget}
          onDeleteCategory={deleteCategory}
          cumulativeUnallocated={cumulativeUnallocated}
          budgetTransfers={budgetTransfers}
          onTransferBudget={transferBudget}
          onDeleteBudgetTransfer={deleteBudgetTransferRecord}
        />
      </div>
      <div style={{ display: tab === "entry" ? "block" : "none" }}>
        <EntryTab
          hasCredit={hasCredit}
          transactions={transactions} month={month} categories={categories} budgets={budgets}
          viewMode={viewMode === "app" ? "app" : "web"} hideAmounts={hideAmounts}
          onAddTransaction={addTransaction} onUpdateTransaction={updateTransaction} onDeleteTransaction={deleteTransaction}
          onAddIncomeCategory={addIncomeCategory} onAddSubcategory={addSubcategory}
          onDeleteCategory={deleteCategory} onDeleteSubcategory={deleteSubcategory}
          walletBalances={walletBalances} walletTransfers={walletTransfers}
          onAddWalletTransfer={addWalletTransfer} onDeleteWalletTransfer={deleteWalletTransfer}
          creditCardSettings={creditCardSettings} creditLedger={creditLedger}
        />
      </div>
      {hasCredit && (
        <div style={{ display: tab === "credit" ? "block" : "none" }}>
          <CreditCardTab
            transactions={transactions}
            creditCardSettings={creditCardSettings}
            onUpsertCreditCardSettings={upsertCreditCardSettings}
            creditLedger={creditLedger}
            onAddCreditLedgerEntry={addCreditLedgerEntry}
            onDeleteCreditLedgerEntry={deleteCreditLedgerEntry}
            onPayCreditTransactions={payCreditTransactions}
            onUpdateCreditPayment={updateCreditPayment}
            onUpdateCreditLedgerEntry={updateCreditLedgerEntry}
            walletBalances={walletBalances}
            hideAmounts={hideAmounts}
            month={month}
            viewMode={viewMode === "app" ? "app" : "web"}
          />
        </div>
      )}
      {isAdmin && (
        <div style={{ display: tab === "users" ? "block" : "none" }}>
          <UsersTab currentUserId={session.user.id} onSelfChanged={() => fetchMyProfile(session.user.id)} viewMode={viewMode === "app" ? "app" : "web"} />
        </div>
      )}
    </>
  );

  // ---------- Khung mobile ----------
  // Trên điện thoại thật (kể cả PWA standalone lẫn tab Safari), hiển thị TRÀN MÀN HÌNH,
  // không còn khung/viền/bóng đổ giả lập điện thoại — vì bản thân màn hình đã là điện thoại rồi.
  // Khung mockup (viền đen bo tròn) chỉ giữ lại khi xem thử "App" trên trình duyệt máy tính, cho dễ hình dung.
  if (viewMode !== "web") {
    const realDevice = isRealMobileDevice();

    const header = (
      <div style={{ padding: realDevice ? "calc(env(safe-area-inset-top, 0px) + 12px) 16px 10px" : "16px 16px 10px" }}>
        <div className="flex items-center justify-between">
          <div>
            <div className="ff-serif" style={{ fontWeight: 700, fontSize: 17, color: T.ink }}>Sổ Tài Chính</div>
          </div>
          <div className="flex items-center gap-1.5">
            {IS_DEV && <IconViewToggle value={viewMode} onChange={handleViewChange} />}
            <button
              type="button" onClick={toggleTheme} aria-label={theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối"}
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: T.card, border: `1px solid ${T.border}`, color: T.sage }}
            >
              {theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
            </button>
            <button
              type="button" onClick={handleLogout} aria-label="Đăng xuất"
              className="w-8 h-8 rounded-lg flex items-center justify-center"
              style={{ background: T.card, border: `1px solid ${T.border}`, color: T.rust }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
        <Greeting session={session} className="text-xs block mt-1.5" style={{ color: T.muted }} />
        <div className="flex items-center justify-between mt-3 gap-2">
          <MonthPicker value={month} onChange={setMonth} className="text-xs px-2 py-1" />
          <div className="flex items-center gap-2">
            {tab !== "overview" && (
              <span className="ff-mono" style={{ fontSize: 11, color: T.muted }}>{txCountThisMonth} khoản</span>
            )}
            <AmountVisibilityToggle hidden={hideAmounts} onChange={setHideAmounts} />
          </div>
        </div>
      </div>
    );

    const bottomNav = (
      <div style={{ display: "flex", borderTop: `1px solid ${T.border}`, background: T.card, padding: realDevice ? "8px 6px calc(env(safe-area-inset-bottom, 0px) + 8px)" : "8px 6px", gap: 4 }}>
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              style={{
                flex: 1, border: "none", background: "transparent", cursor: "pointer",
                display: "flex", flexDirection: "column", alignItems: "center", gap: 3, padding: "6px 0",
                color: active ? T.sage : T.muted,
              }}
            >
              <Icon size={18} strokeWidth={2.3} />
              <span className="ff-sans" style={{ fontSize: 10, fontWeight: 600 }}>{t.shortLabel || t.label}</span>
            </button>
          );
        })}
      </div>
    );

    if (realDevice) {
      return (
        <div className="ff-sans" style={{ position: "fixed", inset: 0, background: T.page, display: "flex", flexDirection: "column", overflow: "hidden" }}>
          <FontImport />
          {header}
          <div style={{ flex: 1, overflowY: "auto", padding: "6px 16px 16px" }}>{content}</div>
          {bottomNav}
        </div>
      );
    }

    // ---- Preview trên desktop: giữ khung bezel điện thoại giả lập, giống hệt app "Việc Của Tôi" ----
    return (
      <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", justifyContent: "center", padding: "24px 12px" }}>
        <FontImport />
        <div
          style={{
            width: 380, maxWidth: "100%", background: T.page, borderRadius: 34,
            border: `8px solid ${T.ink}`, boxShadow: "0 12px 34px rgba(32,38,31,0.22)",
            overflow: "hidden", display: "flex", flexDirection: "column",
          }}
        >
          {header}
          <div style={{ height: 560, overflowY: "auto", padding: "6px 16px 16px" }}>{content}</div>
          {bottomNav}
        </div>
      </div>
    );
  }

  // ---------- Khung web: sidebar CỐ ĐỊNH (fixed) full-bleed bên trái, đúng cấu trúc app "Nhật Ký
  // Giao Dịch" — nội dung bên trong vẫn gói trong khối giữa trang (maxWidth 1280) để giữ cảm giác
  // "dashboard gọn gàng" như trước, chỉ riêng khung sidebar/viền ngoài là tràn hết chiều ngang.
  // "paddingLeft" chừa đúng bề rộng sidebar hiện tại qua CSS var --stc-sidebar-w (Sidebar tự set
  // biến này — xem comment trong hàm Sidebar), nên không cần nâng state sidebarCollapsed lên đây.
  return (
    <div className="ff-sans" style={{ minHeight: "100dvh", background: T.page }}>
      <FontImport />
      <Sidebar
        tab={tab} setTab={setTab} tabs={tabs} txCountThisMonth={txCountThisMonth}
        month={month} setMonth={setMonth} viewMode={viewMode} onViewChange={handleViewChange}
        hideAmounts={hideAmounts} onHideAmountsChange={setHideAmounts}
        theme={theme} onToggleTheme={toggleTheme}
      />
      <div style={{ paddingLeft: "var(--stc-sidebar-w)", transition: "padding-left 160ms ease" }}>
        <main style={{ maxWidth: 1280, margin: "0 auto", padding: "28px 20px" }}>
          <div className="flex items-center justify-between flex-wrap gap-3" style={{ margin: "4px 0 18px" }}>
            <h2 className="ff-serif" style={{ fontWeight: 600, fontSize: 24, color: T.ink, margin: 0 }}>{currentTabLabel}</h2>
            <div className="flex items-center gap-3">
              <Greeting session={session} className="text-sm" style={{ color: T.muted }} />
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium"
                style={{ borderColor: T.border, color: T.rust, background: T.card }}
              >
                <LogOut size={13} /> Đăng xuất
              </button>
            </div>
          </div>
          {content}
        </main>
      </div>
    </div>
  );
}
