import type { Metadata } from "next";
import "./globals.css";
import "./record.css";
import "./history.css";
import "./chat.css";
import "./privacy.css";
import { AiConsentProvider } from "@/components/ai-consent";
import { THEME_KEY } from "@/lib/browser-data";

export const metadata: Metadata = {
  title: "我的健康轨迹 · EpilepsyCare",
  description: "记录癫痫发作与身体不适，整理复诊时需要的信息。",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `(() => {
          const root = document.documentElement;
          const system = window.matchMedia("(prefers-color-scheme: dark)");
          const apply = () => {
            const preference = root.dataset.appearance;
            root.dataset.theme = preference === "dark" || preference === "system" && system.matches ? "dark" : "light";
          };
          try {
            const preference = localStorage.getItem(${JSON.stringify(THEME_KEY)});
            if (preference === "dark" || preference === "system") root.dataset.appearance = preference;
          } catch {}
          apply();
          if (system.addEventListener) system.addEventListener("change", apply);
          else system.addListener(apply);
        })();` }} />
      </head>
      <body><AiConsentProvider>{children}</AiConsentProvider></body>
    </html>
  );
}
