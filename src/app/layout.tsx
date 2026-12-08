import type { Metadata } from "next";
import "./globals.css";
import "./record.css";
import "./history.css";
import "./chat.css";

export const metadata: Metadata = {
  title: "EpilepsyCare · 发作日记",
  description: "记录癫痫发作与身体不适，整理复诊时需要的信息。",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="zh-CN"><body>{children}</body></html>;
}
