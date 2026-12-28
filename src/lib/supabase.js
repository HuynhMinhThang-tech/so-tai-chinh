import { createClient } from "@supabase/supabase-js";

// ---------- Supabase client (cùng cách cấu hình với app "Việc Của Tôi") ----------
// PHẢI đặt 2 biến môi trường sau trong .env (Vite) hoặc Environment Variables của Vercel:
//   VITE_SUPABASE_URL=https://xxxxx.supabase.co
//   VITE_SUPABASE_ANON_KEY=eyJhbGciOi...
// (Có thể dùng LẠI đúng project Supabase và đúng 2 biến môi trường bạn đã tạo cho app
// "Việc Của Tôi" — app này chỉ thêm 4 bảng mới, không đụng tới bảng tasks cũ.)
export const SUPABASE_URL =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_URL) ||
  (typeof process !== "undefined" && process.env && process.env.REACT_APP_SUPABASE_URL) ||
  "";

export const SUPABASE_ANON_KEY =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_SUPABASE_ANON_KEY) ||
  (typeof process !== "undefined" && process.env && process.env.REACT_APP_SUPABASE_ANON_KEY) ||
  "";

export const supabase =
  SUPABASE_URL && SUPABASE_ANON_KEY ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

// Chỉ true khi đang chạy `npm run dev` (Vite dev server) / môi trường development — dùng để ẩn
// hẳn nút chuyển đổi xem thử "Web ⇄ App" khỏi bản THẬT đã build/deploy cho người dùng cuối,
// vì nút đó chỉ có ích lúc code/xem thử giao diện, không nên xuất hiện khi dùng thực tế.
export const IS_DEV =
  (typeof import.meta !== "undefined" && import.meta.env && !!import.meta.env.DEV) ||
  (typeof process !== "undefined" && process.env && process.env.NODE_ENV === "development");
