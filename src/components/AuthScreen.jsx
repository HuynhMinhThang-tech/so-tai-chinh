import { useState } from "react";
import { Mail, UserCircle2, Lock, EyeOff, Eye, Loader2 } from "lucide-react";
import { T } from "../lib/theme.js";
import { isValidPassword, isValidEmail, PASSWORD_RULE_HINT } from "../lib/constants.js";
import { supabase } from "../lib/supabase.js";
import { FontImport } from "./FontImport.jsx";

// ---------- Màn hình Đăng nhập / Đăng ký / Quên mật khẩu / Đặt lại mật khẩu ----------
export function AuthScreen({ initialMode = "login" }) {
  const [mode, setMode] = useState(initialMode); // "login" | "register" | "forgot" | "reset"
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const inputStyle = { borderColor: T.border, color: T.ink, background: T.card };
  const passwordInvalid = (mode === "register" || mode === "reset") && password !== "" && !isValidPassword(password);

  const resetMessages = () => { setError(""); setNotice(""); };

  const handleLogin = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email) || !password) { setError("Vui lòng nhập đầy đủ email và mật khẩu."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
    setSubmitting(false);
    if (err) setError("Email hoặc mật khẩu không đúng.");
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email)) { setError("Email không hợp lệ."); return; }
    if (!displayName.trim()) { setError("Vui lòng nhập tên hiển thị."); return; }
    if (!isValidPassword(password)) { setError(PASSWORD_RULE_HINT); return; }
    if (password !== confirmPassword) { setError("Mật khẩu nhập lại không khớp."); return; }
    setSubmitting(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: { data: { display_name: displayName.trim() } },
    });
    setSubmitting(false);
    if (err) { setError(err.message || "Đăng ký thất bại."); return; }
    if (data.session) {
      // Dự án đã tắt xác nhận email -> đăng nhập được ngay.
      return;
    }
    setNotice("Đăng ký thành công! Vui lòng kiểm tra email để xác nhận tài khoản trước khi đăng nhập.");
    setMode("login");
  };

  const handleForgot = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidEmail(email)) { setError("Email không hợp lệ."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
    });
    setSubmitting(false);
    if (err) { setError(err.message || "Không gửi được email đặt lại mật khẩu."); return; }
    setNotice("Đã gửi email đặt lại mật khẩu. Vui lòng kiểm tra hộp thư (kể cả mục spam).");
  };

  // "Quên mật khẩu" -> tạo mật khẩu MỚI và GHI ĐÈ trực tiếp lên mật khẩu cũ (không có khái
  // niệm "cấp lại"/"chỉnh sửa" mật khẩu cũ) — người dùng bấm vào link trong email, Supabase tự
  // mở app ở đúng trạng thái "reset" (sự kiện PASSWORD_RECOVERY), rồi nhập mật khẩu mới ở đây.
  const handleResetSubmit = async (e) => {
    e.preventDefault();
    resetMessages();
    if (!isValidPassword(password)) { setError(PASSWORD_RULE_HINT); return; }
    if (password !== confirmPassword) { setError("Mật khẩu nhập lại không khớp."); return; }
    setSubmitting(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setSubmitting(false);
    if (err) { setError(err.message || "Không đặt lại được mật khẩu."); return; }
    setNotice("Đặt lại mật khẩu thành công! Bạn đã được đăng nhập bằng mật khẩu mới.");
  };

  const submitHandler = mode === "login" ? handleLogin : mode === "register" ? handleRegister : mode === "forgot" ? handleForgot : handleResetSubmit;

  return (
    <div className="ff-sans" style={{ minHeight: "100vh", background: T.page, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <FontImport />
      <div className="rounded-2xl bg-white p-6 w-full max-w-sm" style={{ boxShadow: "0 16px 40px rgba(32,38,31,0.14)" }}>
        <div className="mb-5 text-center">
          <div className="ff-serif" style={{ fontWeight: 700, fontSize: 22, color: T.ink }}>Sổ Tài Chính</div>
          <p className="text-xs mt-1" style={{ color: T.muted }}>
            {mode === "login" && "Đăng nhập để tiếp tục"}
            {mode === "register" && "Tạo tài khoản mới"}
            {mode === "forgot" && "Khôi phục mật khẩu"}
            {mode === "reset" && "Đặt mật khẩu mới"}
          </p>
        </div>

        {error && <div className="rounded-lg px-3 py-2 text-xs mb-3" style={{ background: T.rustSoft, color: T.rust }}>{error}</div>}
        {notice && <div className="rounded-lg px-3 py-2 text-xs mb-3" style={{ background: T.greenSoft, color: T.green }}>{notice}</div>}

        <form onSubmit={submitHandler} className="space-y-3">
          {mode !== "reset" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Email</label>
              <div className="relative">
                <Mail size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
                  placeholder="ban@vidu.com" className="w-full rounded-lg border pl-8 pr-3 py-2 text-sm focus:outline-none" style={inputStyle} />
              </div>
            </div>
          )}

          {mode === "register" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Tên hiển thị</label>
              <div className="relative">
                <UserCircle2 size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type="text" value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name"
                  placeholder="Tên của bạn" className="w-full rounded-lg border pl-8 pr-3 py-2 text-sm focus:outline-none" style={inputStyle} />
              </div>
            </div>
          )}

          {mode !== "forgot" && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>{mode === "reset" ? "Mật khẩu mới" : "Mật khẩu"}</label>
              <div className="relative">
                <Lock size={14} style={{ color: T.muted, position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)" }} />
                <input type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  placeholder="••••••••" className="w-full rounded-lg border pl-8 pr-9 py-2 text-sm focus:outline-none"
                  style={passwordInvalid ? { ...inputStyle, borderColor: T.rust } : inputStyle} />
                <button type="button" onClick={() => setShowPw((v) => !v)} className="absolute" style={{ right: 8, top: "50%", transform: "translateY(-50%)", color: T.muted }}>
                  {showPw ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
              {(mode === "register" || mode === "reset") && (
                <p className="text-[11px] mt-1" style={{ color: passwordInvalid ? T.rust : T.muted }}>{PASSWORD_RULE_HINT}</p>
              )}
            </div>
          )}

          {(mode === "register" || mode === "reset") && (
            <div>
              <label className="text-xs mb-1 block" style={{ color: T.muted }}>Nhập lại mật khẩu</label>
              <input type={showPw ? "text" : "password"} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)}
                autoComplete="new-password" placeholder="••••••••" className="w-full rounded-lg border px-3 py-2 text-sm focus:outline-none" style={inputStyle} />
            </div>
          )}

          {mode === "login" && (
            <div className="text-right">
              <button type="button" onClick={() => { resetMessages(); setMode("forgot"); }} className="text-xs font-medium" style={{ color: T.sage }}>
                Quên mật khẩu?
              </button>
            </div>
          )}

          <button type="submit" disabled={submitting} className="w-full rounded-lg text-white text-sm font-medium py-2.5 flex items-center justify-center gap-1.5 disabled:opacity-50" style={{ background: T.inkSolid }}>
            {submitting && <Loader2 size={14} className="animate-spin" />}
            {mode === "login" && "Đăng nhập"}
            {mode === "register" && "Đăng ký"}
            {mode === "forgot" && "Gửi email đặt lại mật khẩu"}
            {mode === "reset" && "Lưu mật khẩu mới"}
          </button>
        </form>

        {mode !== "reset" && (
          <p className="text-xs text-center mt-4" style={{ color: T.muted }}>
            {mode === "login" ? (
              <>Chưa có tài khoản?{" "}
                <button onClick={() => { resetMessages(); setMode("register"); }} className="font-semibold" style={{ color: T.sage }}>Đăng ký</button>
              </>
            ) : (
              <>Đã có tài khoản?{" "}
                <button onClick={() => { resetMessages(); setMode("login"); }} className="font-semibold" style={{ color: T.sage }}>Đăng nhập</button>
              </>
            )}
          </p>
        )}
      </div>
    </div>
  );
}
