import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import imageMap from "./src/lib/image-map.json" with { type: "json" };

/**
 * بيدخّل خريطة الصور جوه HTML نفسه. السكربت الصغير اللي في index.html بيستخدمها
 * عشان يبدأ تحميل أول صور المنيو قبل ما حزمة الجافاسكريبت تنزل — ده بيقصّر
 * أكبر جزء في زمن LCP (تأجيل طلب الصورة).
 */
function inlineImageMap(): Plugin {
  return {
    name: "inline-image-map",
    transformIndexHtml(html) {
      return html.replace("/*__IMAGE_MAP__*/ {}", JSON.stringify(imageMap));
    },
  };
}

/**
 * بيحقن بيانات Supabase في سكربت تسخين المنيو اللي في index.html. من غير كده
 * العناصر النائبة (%VITE_...%) بتفضل زي ما هي والطلب المبكر مبيحصلش خالص.
 */
function inlineBootEnv(env: Record<string, string>): Plugin {
  return {
    name: "inline-boot-env",
    transformIndexHtml(html) {
      const values: Record<string, string> = {
        "%VITE_SUPABASE_URL%": env.VITE_SUPABASE_URL || "",
        "%VITE_SUPABASE_PUBLISHABLE_KEY%": env.VITE_SUPABASE_PUBLISHABLE_KEY || "",
      };
      return Object.entries(values).reduce(
        (out, [placeholder, value]) => out.split(`"${placeholder}"`).join(JSON.stringify(value)),
        html,
      );
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  return {
    plugins: [react(), inlineImageMap(), inlineBootEnv(env)],
    build: {
      sourcemap: false,
      rollupOptions: {
        output: {
          // مكتبات ثابتة في chunk واحد بيتكاش مع كل نشر — وعدد طلبات أقل للمنيو
          manualChunks(id) {
            if (!id.includes("node_modules")) return;
            if (id.includes("lucide-react")) return "icons";
            if (
              id.includes("react-router-dom") ||
              id.includes("@supabase") ||
              id.includes("react-dom") ||
              id.includes("node_modules/react/") ||
              id.includes("node_modules/scheduler/")
            ) {
              return "vendor";
            }
          },
        },
      },
    },
  };
});
