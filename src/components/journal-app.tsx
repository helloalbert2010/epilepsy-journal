"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  BookOpen,
  ChartNoAxesColumn,
  ChevronDown,
  Clock3,
  HardDrive,
  House,
  Info,
  MessageCircle,
  Moon,
  Settings2,
  ShieldCheck,
  Sun,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EventDraft, EventRecord } from "@/lib/events";
import { eventStore } from "@/lib/event-store";
import { ACTIVE_CHAT_SESSION_KEY, CHAT_STORAGE_PREFIX } from "@/lib/browser-data";
import { RecordScreen } from "./record-screen";
import { HistoryScreen } from "./history-screen";
import { ChatScreen } from "./chat-screen";
import { useAiConsent } from "@/components/ai-consent";

type Screen = "record" | "history" | "chat";
type EventSource = Pick<EventRecord, "rawText" | "images" | "answers" | "aiAssisted">;

const NAV = [
  { screen: "record", href: "/", label: "我的健康轨迹", mobileLabel: "记一笔", icon: House },
  { screen: "history", href: "/history", label: "历史记录", mobileLabel: "历史记录", icon: Clock3 },
  { screen: "chat", href: "/chat", label: "复诊回顾", mobileLabel: "记录回顾", icon: ChartNoAxesColumn },
] as const;

const THEME_KEY = "epilepsy-journal.theme";

export function JournalApp({ screen }: { screen: Screen }) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);
  const menu = useRef<HTMLDetailsElement>(null);
  const menuTrigger = useRef<HTMLElement>(null);
  const updates = useRef<BroadcastChannel | null>(null);
  const router = useRouter();
  const { revokeConsent } = useAiConsent();

  useEffect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) {
        menu.current?.removeAttribute("open");
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  useEffect(() => {
    let savedTheme: string | null = null;
    try {
      savedTheme = localStorage.getItem(THEME_KEY);
    } catch {
      // Follow the system setting when browser storage is unavailable.
    }
    const resolvedTheme = savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.theme = resolvedTheme;
    setTheme(resolvedTheme);
  }, []);

  useEffect(() => {
    let active = true;
    async function readEvents() {
      try {
        const records = await eventStore.read();
        if (active) {
          setEvents(records);
          setStorageError("");
        }
      } catch {
        if (active) setStorageError("无法读取此浏览器中的记录。请检查浏览器存储设置。");
      } finally {
        if (active) setReady(true);
      }
    }
    const channel = typeof BroadcastChannel === "function" ? new BroadcastChannel("epilepsy-journal-events") : null;
    updates.current = channel;
    if (channel) channel.onmessage = readEvents;
    void readEvents();
    window.addEventListener("focus", readEvents);
    return () => {
      active = false;
      updates.current = null;
      channel?.close();
      window.removeEventListener("focus", readEvents);
    };
  }, []);

  async function save(draft: EventDraft, source?: EventSource, files?: File[]) {
    const event = {
      ...draft,
      ...source,
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    };
    try {
      await eventStore.save(event, files);
      setEvents((current) => [event, ...current.filter((item) => item.id !== event.id)]);
      updates.current?.postMessage("saved");
    } catch {
      throw new Error("保存失败。请确认浏览器允许本地存储后重试。");
    }
  }

  async function deleteEvent(id: string) {
    await eventStore.delete(id);
    setEvents((current) => current.filter((event) => event.id !== id));
    updates.current?.postMessage("deleted");
  }

  async function deleteUserRecords() {
    await eventStore.deleteUserRecords();
    for (let index = localStorage.length - 1; index >= 0; index -= 1) {
      const key = localStorage.key(index);
      if (key?.startsWith(CHAT_STORAGE_PREFIX)) localStorage.removeItem(key);
    }
    sessionStorage.removeItem(ACTIVE_CHAT_SESSION_KEY);
    revokeConsent();
    setEvents((current) => current.filter((event) => event.isSample));
    updates.current?.postMessage("deleted-user-records");
  }

  function navigation(isMenu = false, mobile = false) {
    return NAV.map(({ screen: key, href, label, mobileLabel, icon: Icon }) => (
      <Link
        key={key}
        href={href}
        aria-current={screen === key ? "page" : undefined}
        onClick={isMenu ? () => menu.current?.removeAttribute("open") : undefined}
      >
        <Icon aria-hidden size={16} strokeWidth={1.8} />
        <span>{mobile ? mobileLabel : label}</span>
      </Link>
    ));
  }

  function toggleTheme() {
    const nextTheme = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = nextTheme;
    setTheme(nextTheme);
    try {
      localStorage.setItem(THEME_KEY, nextTheme);
    } catch {
      // The selected theme remains active for this page session.
    }
  }

  const ThemeIcon = theme === "dark" ? Moon : Sun;

  return (
    <div className={`app-shell app-shell-${screen}`}>
      <aside className="app-sidebar" aria-label="应用导航">
        <Link href="/" className="sidebar-wordmark" aria-label="EpilepsyCare 我的健康轨迹首页">
          <Activity className="sidebar-brand-icon" aria-hidden strokeWidth={1.8} />
          <span>EpilepsyCare</span>
        </Link>
        <nav className="sidebar-nav" aria-label="主导航">{navigation()}</nav>
        <div className="sidebar-storage">
          <HardDrive aria-hidden size={16} strokeWidth={1.8} />
          <span><strong>本地保存</strong><small>记录保存在此浏览器</small></span>
        </div>
        <div className="sidebar-secondary">
          <button type="button" onClick={toggleTheme}><Settings2 aria-hidden size={17} />{theme === "dark" ? "浅色外观" : "深色外观"}</button>
          <button type="button" onClick={revokeConsent}><ShieldCheck aria-hidden size={17} />撤回 AI 授权</button>
          <details className="sidebar-about">
            <summary><Info aria-hidden size={17} />关于 EpilepsyCare</summary>
            <p>记录发作和身体不适，整理信息供复诊时回顾。诊断和治疗请与医生讨论。</p>
            <Link href="/privacy" className="sidebar-privacy-link">隐私与数据处理说明</Link>
          </details>
        </div>
      </aside>
      <header className="app-header">
        <div className="app-header-inner">
          <Link href="/" className="wordmark" aria-label="EpilepsyCare 我的健康轨迹首页">
            <Activity className="brand-icon" aria-hidden strokeWidth={1.9} />
            <span>EpilepsyCare</span>
          </Link>
          <nav className="app-nav app-nav-desktop" aria-label="主导航">{navigation()}</nav>
          <details className="app-menu" ref={menu} onKeyDown={(event) => {
            if (event.key === "Escape" && menu.current?.open) {
              menu.current.open = false;
              menuTrigger.current?.focus();
            }
          }}>
            <summary aria-label="打开导航菜单与本地保存信息" ref={menuTrigger}>
              <span className="menu-storage-icon"><HardDrive aria-hidden strokeWidth={1.7} /></span>
              <span className="menu-label">本地保存</span>
              <ChevronDown aria-hidden className="menu-chevron" size={16} />
            </summary>
            <div className="app-menu-panel">
              <nav aria-label="快捷导航">{navigation(true)}</nav>
              <div className="storage-status">
                <HardDrive aria-hidden size={14} /> 记录保存在此浏览器
              </div>
            </div>
          </details>
          <button className="theme-toggle" type="button" onClick={toggleTheme}
            aria-label={theme === "dark" ? "切换到浅色外观" : "切换到深色外观"}
            title={theme === "dark" ? "切换到浅色外观" : "切换到深色外观"}>
            <ThemeIcon aria-hidden size={19} strokeWidth={1.8} />
          </button>
        </div>
      </header>
      <nav className="app-nav app-nav-mobile" aria-label="主导航">{navigation(false, true)}</nav>
      <main className="app-main">
        {storageError && <p className="form-error" role="alert">{storageError}</p>}
        {screen === "record" && <RecordScreen onSave={save} recentEvents={events} ready={ready}
          storageUnavailable={!!storageError} onOpenHistory={() => router.push("/history")} />}
        {screen === "history" && <HistoryScreen events={events} ready={ready} onDelete={deleteEvent} onDeleteUserRecords={deleteUserRecords} />}
        {screen === "chat" && <ChatScreen events={events} ready={ready} />}
      </main>
      <footer className="app-footer">
        <ShieldCheck aria-hidden size={15} /> 辅助整理可供复诊参考。诊断和治疗请与医生讨论。
      </footer>
    </div>
  );
}
