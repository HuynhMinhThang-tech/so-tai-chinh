import { T } from "../lib/theme.js";

export const FontImport = () => (
  <style>{`
    @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');
    :root {
      --stc-page:#FAF9F5; --stc-card:#FFFFFF; --stc-ink:#1C1B18; --stc-muted:#6B6963;
      --stc-border:#E7E5E0; --stc-green:#15803D; --stc-green-soft:#E7F3EC;
      --stc-sage:#C96442; --stc-sage-soft:#F6E7E1; --stc-olive:#B45309; --stc-olive-soft:#FBF0DE;
      --stc-rust:#B91C1C; --stc-rust-soft:#FBEAEA; --stc-evening:#3E4C6B;
      --stc-sidebar-w: 256px;
      /* Không định nghĩa lại trong :root.dark bên dưới -> luôn giữ nguyên giá trị này ở cả 2 theme */
      --stc-ink-solid:#1C1B18; --stc-green-solid:#15803D; --stc-rust-solid:#B91C1C;
    }
    :root.dark {
      --stc-page:#181715; --stc-card:#22211E; --stc-ink:#F2EFE9; --stc-muted:#A6A39B;
      --stc-border:#32302B; --stc-green:#34E3A0; --stc-green-soft:rgba(52,227,160,0.16);
      --stc-sage:#D97757; --stc-sage-soft:rgba(217,119,87,0.16); --stc-olive:#D99A4E;
      --stc-olive-soft:rgba(217,154,78,0.16); --stc-rust:#FF7A85; --stc-rust-soft:rgba(255,122,133,0.16);
      --stc-evening:#8B9BD6;
    }
    .ff-serif { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .ff-sans { font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    .ff-mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
    /* Tailwind "bg-white" là class cố định (hex trắng thẳng, không qua T/var) — đè lại bằng
       var(--stc-card) để mọi thẻ card (và NodeBox trong Trực quan dòng tiền) đổi đúng nền theo
       Giao diện Sáng/Tối, tránh chữ var(--stc-ink) gần trắng bị "mất tích" trên nền trắng cứng. */
    .bg-white { background-color: var(--stc-card) !important; }
    .rounded-2xl.bg-white { border: 1px solid ${T.border}; box-shadow: none; border-radius: 12px !important; }
    .rounded-xl { border-radius: 8px !important; }
    /* Nền giờ sáng hơn (kem ấm thay vì ô-liu đậm) nên nhích đậm chữ lên 1 chút cho dễ đọc —
       chỉ ảnh hưởng chữ KHÔNG có class font-weight riêng (font-medium/semibold/bold vẫn giữ
       nguyên như cũ vì class trên chính thẻ luôn thắng giá trị kế thừa từ body). */
    body { font-weight: 500; }
    /* ---- PWA trên iPhone: khi mở từ màn hình chính (standalone), chặn hiệu ứng
       cuộn nẩy (rubber-banding) làm lộ khoảng trắng phía sau, và chặn zoom 2 ngón tay ngoài ý muốn ---- */
    html, body {
      height: 100%;
      margin: 0;
      background: ${T.card};
      overscroll-behavior: none;
      touch-action: pan-x pan-y;
    }
  `}</style>
);
