"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Activity, BookOpen, ChevronDown, CirclePlus, HardDrive, MessageCircle, ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EventDraft, EventRecord } from "@/lib/events";
import { eventStore } from "@/lib/event-store";
import { RecordScreen } from "./record-screen";
import { HistoryScreen } from "./history-screen";
import { ChatScreen } from "./chat-screen";

type Screen = "record" | "history" | "chat";
type EventSource = Pick<EventRecord, "rawText" | "images" | "answers">;

const NAV = [
  { screen: "record", href: "/", label: "记一笔", icon: CirclePlus },
  { screen: "history", href: "/history", label: "历史记录", icon: BookOpen },
  { screen: "chat", href: "/chat", label: "与 AI 对话", icon: MessageCircle },
] as const;

export function JournalApp({ screen }: { screen: Screen }) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const menu = useRef<HTMLDetailsElement>(null);
  const menuTrigger = useRef<HTMLElement>(null);
  const updates = useRef<BroadcastChannel | null>(null);
  const router = useRouter();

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

  function navigation(isMenu = false) {
    return NAV.map(({ screen: key, href, label, icon: Icon }) => (
      <Link
        key={key}
        href={href}
        aria-current={screen === key ? "page" : undefined}
        onClick={isMenu ? () => menu.current?.removeAttribute("open") : undefined}
      >
        <Icon aria-hidden size={16} strokeWidth={1.8} />
        <span>{label}</span>
      </Link>
    ));
  }

  return (
    <div className={`app-shell app-shell-${screen}`}>
      <header className="app-header">
        <div className="app-header-inner">
          <Link href="/" className="wordmark" aria-label="EpilepsyCare 发作日记首页">
            <Activity className="brand-icon" aria-hidden strokeWidth={1.9} />
            {screen === "record" && (
              <svg className="home-brand-wave" viewBox="0 0 78 46" aria-hidden="true" focusable="false">
                <path d="M3 29h7q2 0 3-2l5-8q1-2 2 0l8 20q1 3 2-1L40 5q1-4 2 0l9 36q1 3 2 0l7-17q1-3 3 0l3 4q1 1 4 1h5"
                  fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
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
        </div>
      </header>
      <nav className="app-nav app-nav-mobile" aria-label="主导航">{navigation()}</nav>
      <main className="app-main">
        {storageError && <p className="form-error" role="alert">{storageError}</p>}
        {screen === "record" && <RecordScreen onSave={save} recentEvents={events} onOpenHistory={() => router.push("/history")} />}
        {screen === "history" && <HistoryScreen events={events} ready={ready} />}
        {screen === "chat" && <ChatScreen events={events} ready={ready} />}
      </main>
      <footer className="app-footer">
        <ShieldCheck aria-hidden size={15} /> AI 整理可供复诊参考。诊断和治疗请与医生讨论。
      </footer>
    </div>
  );
}
