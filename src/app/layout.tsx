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
    <html lang="zh-CN" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: `try {
          if (localStorage.getItem(${JSON.stringify(THEME_KEY)}) === "light") {
            document.documentElement.dataset.theme = "light";
          }
        } catch {}` }} />
      </head>
      <body><AiConsentProvider>{children}</AiConsentProvider></body>
    </html>
  );
}
