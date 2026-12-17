"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ChartNoAxesColumn,
  Clock3,
  HardDrive,
  House,
  Info,
  X,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EventDraft, EventRecord } from "@/lib/events";
import { eventStore } from "@/lib/event-store";
import { ACTIVE_CHAT_SESSION_KEY, CHAT_STORAGE_PREFIX, THEME_KEY, type ThemePreference } from "@/lib/browser-data";
import { RecordScreen } from "./record-screen";
import { HistoryScreen } from "./history-screen";
import { ChatScreen } from "./chat-screen";
import { useAiConsent } from "@/components/ai-consent";

type Screen = "record" | "history" | "chat";
type EventSource = Pick<EventRecord, "rawText" | "images" | "answers" | "aiAssisted">;

const NAV = [
  { screen: "record", href: "/", label: "我的健康轨迹", mobileLabel: "记一笔", icon: House },
  { screen: "history", href: "/history", label: "历史记录", mobileLabel: "历史记录", icon: Clock3 },
  { screen: "chat", href: "/chat", label: "健康回顾", mobileLabel: "健康回顾", icon: ChartNoAxesColumn },
] as const;

export function JournalApp({ screen }: { screen: Screen }) {
  const [events, setEvents] = useState<EventRecord[]>([]);
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [themePreference, setThemePreference] = useState<ThemePreference>("light");
  const settings = useRef<HTMLDialogElement>(null);
  const [authorized, setAuthorized] = useState(false);
  const updates = useRef<BroadcastChannel | null>(null);
  const router = useRouter();
  const { hasConsent, revokeConsent } = useAiConsent();

  useEffect(() => {
    const preference = document.documentElement.dataset.appearance;
    setThemePreference(preference === "dark" || preference === "system" ? preference : "light");
  }, []);

  function openSettings() {
    setAuthorized(hasConsent());
    settings.current?.showModal();
  }

  function selectAppearance(preference: ThemePreference) {
    const root = document.documentElement;
    root.dataset.appearance = preference;
    const systemIsDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = preference === "dark" || preference === "system" && systemIsDark ? "dark" : "light";
    setThemePreference(preference);
    try {
      localStorage.setItem(THEME_KEY, preference);
    } catch {
      // The selected appearance still applies while the app is open.
    }
  }

  function revokeAuthorization() {
    revokeConsent();
    setAuthorized(hasConsent());
  }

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

  function navigation(mobile = false) {
    return NAV.map(({ screen: key, href, label, mobileLabel, icon: Icon }) => (
      <Link
        key={key}
        href={href}
        aria-current={screen === key ? "page" : undefined}
      >
        <Icon aria-hidden size={16} strokeWidth={1.8} />
        <span>{mobile ? mobileLabel : label}</span>
      </Link>
    ));
  }

  return (
    <div className={`app-shell app-shell-${screen}`}>
      <span className="sidebar-reveal-zone" aria-hidden="true" />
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
          <button type="button" onClick={openSettings}><Settings2 aria-hidden size={17} />外观设置</button>
          <button type="button" onClick={openSettings}><ShieldCheck aria-hidden size={17} />AI 授权</button>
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
          <span className="header-storage"><HardDrive aria-hidden size={16} />本地保存</span>
          <button className="icon-action header-settings" type="button" onClick={openSettings} aria-label="打开设置">
            <Settings2 aria-hidden size={19} />
          </button>
        </div>
      </header>
      <nav className="app-nav app-nav-mobile" aria-label="主导航">{navigation(true)}</nav>
      <main className="app-main">
        {storageError && <p className="form-error" role="alert">{storageError}</p>}
        {screen === "record" && <RecordScreen onSave={save} recentEvents={events} ready={ready}
          storageUnavailable={!!storageError} onOpenHistory={() => router.push("/history")} />}
        {screen === "history" && <HistoryScreen events={events} ready={ready} onDelete={deleteEvent} onDeleteUserRecords={deleteUserRecords} />}
        {screen === "chat" && <ChatScreen events={events} ready={ready} />}
      </main>
      <dialog ref={settings} className="settings-dialog modal-surface" aria-labelledby="settings-title">
        <header className="section-heading">
          <h2 id="settings-title">设置</h2>
          <button className="icon-action" type="button" onClick={() => settings.current?.close()} aria-label="关闭设置">
            <X aria-hidden size={18} />
          </button>
        </header>
        <fieldset className="settings-appearance">
          <legend>外观</legend>
          <div className="appearance-options">
            {([["light", "浅色"], ["dark", "深色"], ["system", "跟随系统"]] as const).map(([value, label]) => (
              <label key={value}>
                <input type="radio" name="appearance" checked={themePreference === value} onChange={() => selectAppearance(value)} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        <section className="settings-section">
          <h3>本地保存</h3>
          <p>记录和图片附件保存在此浏览器。</p>
        </section>
        <section className="settings-section">
          <h3>AI 授权</h3>
          <p role="status">{authorized ? "已授权。你可以随时撤回。" : "当前未授权。使用 AI 功能时会再次询问。"}</p>
          <button className="secondary-action" type="button" onClick={revokeAuthorization} disabled={!authorized}>撤回 AI 授权</button>
        </section>
        <section className="settings-section">
          <h3>关于 EpilepsyCare</h3>
          <Link className="text-action" href="/privacy" onClick={() => settings.current?.close()}>隐私与数据处理说明</Link>
        </section>
      </dialog>
      <footer className="app-footer">
        <ShieldCheck aria-hidden size={15} /> 辅助整理可供复诊参考。诊断和治疗请与医生讨论。
      </footer>
    </div>
  );
}
