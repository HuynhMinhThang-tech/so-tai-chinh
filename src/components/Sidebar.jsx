import { useState, useLayoutEffect } from "react";
import { PanelLeftOpen, PanelLeftClose, Sun, Moon } from "lucide-react";
import { SIDEBAR_COLLAPSED_KEY, SIDEBAR_W_COLLAPSED, SIDEBAR_W_EXPANDED } from "../lib/constants.js";
import { T } from "../lib/theme.js";
import { MonthPicker, ViewToggle, AmountVisibilityToggle } from "./common.jsx";
import { IS_DEV } from "../lib/supabase.js";

// ---------- Sidebar (web) — cùng khuôn với sidebar app "Việc Của Tôi" ----------
export function Sidebar({ tab, setTab, tabs, txCountThisMonth, month, setMonth, viewMode, onViewChange, hideAmounts, onHideAmountsChange, theme, onToggleTheme }) {
  // "Thu gọn" là trạng thái RIÊNG của Sidebar (giống cách a.zip làm) — không lift lên App, vì
  // phần còn lại của app không cần biết, chỉ cần biết sidebar hiện rộng bao nhiêu để chừa chỗ.
  // Kênh chia sẻ bề rộng đó là 1 CSS variable (--stc-sidebar-w) gắn lên <html>, y hệt cách "theme"
  // dùng class "dark" — App chỉ cần đọc var() này, không cần prop/state thêm.
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === "1");
  // useLayoutEffect (thay vì useEffect) để áp bề rộng TRƯỚC khi trình duyệt vẽ khung hình đầu
  // tiên — tránh nháy 1 khung hình sai bề rộng khi tải lại trang lúc sidebar đang ở trạng thái thu gọn.
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--stc-sidebar-w", `${collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED}px`);
    localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? "1" : "0");
  }, [collapsed]);

  return (
    <aside
      style={{
        position: "fixed", top: 0, left: 0, bottom: 0, zIndex: 30,
        width: collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED,
        display: "flex", flexDirection: "column",
        background: T.page, borderRight: `1px solid ${T.border}`,
        transition: "width 160ms ease", overflow: "hidden",
      }}
    >
      {/* Hàng đầu: logo + nút thu gọn/mở rộng */}
      <div
        style={{
          height: 56, flexShrink: 0, display: "flex", alignItems: "center",
          justifyContent: collapsed ? "center" : "space-between",
          padding: collapsed ? 0 : "0 8px 0 14px", borderBottom: `1px solid ${T.border}`,
        }}
      >
        {!collapsed && (
          <div className="ff-serif" style={{ fontWeight: 700, fontSize: 16, color: T.ink, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            Sổ Tài Chính
          </div>
        )}
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          title={collapsed ? "Mở rộng" : "Thu gọn"}
          style={{
            border: "none", background: "transparent", cursor: "pointer", color: T.muted,
            display: "flex", alignItems: "center", justifyContent: "center",
            width: 28, height: 28, borderRadius: 6, flexShrink: 0,
          }}
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>

      {/* Nav dạng pill, cuộn riêng nếu danh sách tab dài */}
      <nav className="ff-sans" style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 10, display: "flex", flexDirection: "column", gap: 3 }}>
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              title={collapsed ? t.label : undefined}
              style={{
                display: "flex", alignItems: "center", gap: 10, cursor: "pointer",
                textAlign: "left", padding: collapsed ? "9px 0" : "9px 12px",
                justifyContent: collapsed ? "center" : "flex-start",
                borderRadius: 10, border: `1px solid ${active ? T.border : "transparent"}`,
                background: active ? T.card : "transparent", color: active ? T.ink : T.muted,
                fontWeight: active ? 700 : 600, fontSize: 13.5, whiteSpace: "nowrap", overflow: "hidden",
              }}
            >
              <Icon size={16} strokeWidth={2.3} style={{ color: active ? T.sage : T.muted, flexShrink: 0 }} />
              {!collapsed && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{t.label}</span>}
            </button>
          );
        })}

        {!collapsed && (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 11, color: T.muted, marginBottom: 6, fontWeight: 700 }}>BỘ LỌC &amp; GIAO DIỆN</div>
            <MonthPicker value={month} onChange={setMonth} className="w-full" />
            <div className="flex gap-1.5 mt-2">
              {IS_DEV && <ViewToggle value={viewMode} onChange={onViewChange} />}
              <AmountVisibilityToggle hidden={hideAmounts} onChange={onHideAmountsChange} full={!IS_DEV} />
            </div>
          </div>
        )}
      </nav>

      {/* Khối cuối: nút chuyển Giao diện Sáng/Tối */}
      <div style={{ padding: 10, borderTop: `1px solid ${T.border}`, flexShrink: 0 }}>
        <button
          type="button"
          onClick={onToggleTheme}
          title={collapsed ? (theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối") : undefined}
          className="ff-sans"
          style={{
            width: "100%", display: "flex", alignItems: "center", gap: 10,
            justifyContent: collapsed ? "center" : "flex-start",
            padding: collapsed ? "9px 0" : "9px 12px", borderRadius: 10, border: `1px solid ${T.border}`,
            background: T.card, color: T.ink, cursor: "pointer", fontSize: 13, fontWeight: 700,
          }}
        >
          {theme === "dark"
            ? <Sun size={16} style={{ color: T.sage, flexShrink: 0 }} />
            : <Moon size={16} style={{ color: T.sage, flexShrink: 0 }} />}
          {!collapsed && <span>{theme === "dark" ? "Giao diện Sáng" : "Giao diện Tối"}</span>}
        </button>
      </div>
    </aside>
  );
}
