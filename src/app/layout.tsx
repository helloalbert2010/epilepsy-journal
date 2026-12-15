import type { Metadata } from "next";
import "./globals.css";
import "./record.css";
import "./history.css";
import "./chat.css";
import "./privacy.css";
import { AiConsentProvider } from "@/components/ai-consent";

export const metadata: Metadata = {
  title: "我的健康轨迹 · EpilepsyCare",
  description: "记录癫痫发作与身体不适，整理复诊时需要的信息。",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body><AiConsentProvider>{children}</AiConsentProvider></body></html>;
}
