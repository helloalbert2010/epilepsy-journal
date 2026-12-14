"use client";

import Link from "next/link";
import {
  Activity,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ClipboardList,
  MessageSquareMore,
  PanelLeft,
  Plus,
  Square,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { EventRecord } from "@/lib/events";
import { useAiConsent } from "@/components/ai-consent";
import { ACTIVE_CHAT_SESSION_KEY, CHAT_STORAGE_PREFIX } from "@/lib/browser-data";

type Message = { role: "user" | "assistant"; content: string; sourceIds?: string[] };
type Conversation = { id: string; updatedAt: number; messages: Message[] };
type PendingQuestion = { id: string; content: string };
type ChatDraft = { text: string; error?: string };

const EMPTY_MESSAGES: Message[] = [];

const EXAMPLES = [
  { icon: CalendarDays, text: "过去一周的发作比过去一个月更频繁吗？" },
  { icon: Activity, text: "帮我整理最近三次记录的发作表现和恢复情况。" },
  { icon: ClipboardList, text: "结合我的记录，帮我整理一下下次复诊可以聊的重点。" },
];

type AssistantState = "ready" | "thinking" | "answered" | "error";

function AssistantMark({ state }: { state: AssistantState }) {
  return (
    <span className="assistant-mark" data-state={state} aria-hidden="true">
      <span className="assistant-face">
        <span className="assistant-eyes"><i /><i /></span>
        <span className="assistant-mouth" />
      </span>
    </span>
  );
}

function readConversation(value: string | null): Conversation | null {
  if (!value) return null;
  try {
    const item = JSON.parse(value) as Conversation | null;
    if (item && typeof item.id === "string" && Number.isFinite(item.updatedAt) &&
        Array.isArray(item.messages) && item.messages.length && item.messages.every((message) =>
          (message?.role === "user" || message?.role === "assistant") &&
          typeof message.content === "string" &&
          (message.sourceIds === undefined || Array.isArray(message.sourceIds) &&
            message.sourceIds.every((id) => typeof id === "string")))) {
      return item;
    }
  } catch {
    return null;
  }
  return null;
}

function replaceConversation(current: Conversation[], id: string, conversation: Conversation | null) {
  const remaining = current.filter((chat) => chat.id !== id);
  if (!conversation) return remaining;
  return [...remaining, conversation].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function ChatScreen({ events, ready }: { events: EventRecord[]; ready: boolean }) {
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, ChatDraft>>({});
  const [pending, setPending] = useState<PendingQuestion | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const thread = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const historyToggle = useRef<HTMLButtonElement>(null);
  const historyClose = useRef<HTMLButtonElement>(null);
  const controller = useRef<AbortController | null>(null);
  const { requestConsent } = useAiConsent();

  useEffect(() => {
    try {
      const history = [];
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        if (!key?.startsWith(CHAT_STORAGE_PREFIX)) continue;
        const conversation = readConversation(localStorage.getItem(key));
        if (conversation) history.push(conversation);
      }
      setConversations(history.sort((a, b) => b.updatedAt - a.updatedAt));
      const selected = sessionStorage.getItem(ACTIVE_CHAT_SESSION_KEY);
      if (selected && history.some(({ id }) => id === selected)) setActiveId(selected);
    } catch {
      setHistoryError("暂时无法读取此浏览器的对话历史。");
    }

    function syncHistory(event: StorageEvent) {
      if (event.storageArea !== localStorage) return;
      if (event.key === null) setConversations([]);
      else if (event.key.startsWith(CHAT_STORAGE_PREFIX)) {
        const id = event.key.slice(CHAT_STORAGE_PREFIX.length);
        setConversations((current) => replaceConversation(current, id, readConversation(event.newValue)));
      }
    }
    window.addEventListener("storage", syncHistory);
    return () => {
      window.removeEventListener("storage", syncHistory);
      controller.current?.abort();
    };
  }, []);

  const active = conversations.find((conversation) => conversation.id === activeId);
  const messages = active?.messages ?? EMPTY_MESSAGES;
  const waitingQuestion = pending?.id === activeId ? pending.content : null;
  const draft = drafts[activeId];
  const assistantState: AssistantState = waitingQuestion ? "thinking" : draft?.error ? "error" : messages.length ? "answered" : "ready";
  const assistantStatus = {
    ready: ready ? "随时可以开始" : "正在读取记录…",
    thinking: "正在查阅相关记录…",
    answered: "已整理好，可以继续提问",
    error: "这次查阅未完成，可以重试",
  }[assistantState];

  useEffect(() => {
    if (!active) return;
    try {
      sessionStorage.setItem(ACTIVE_CHAT_SESSION_KEY, active.id);
    } catch {
      // The conversation itself is saved independently.
    }
  }, [active]);

  useEffect(() => {
    if (historyOpen) historyClose.current?.focus();
  }, [historyOpen]);

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [activeId, messages, waitingQuestion]);

  function closeHistory() {
    setHistoryOpen(false);
    historyToggle.current?.focus();
  }

  function switchConversation(id: string) {
    if (!id) {
      try {
        sessionStorage.removeItem(ACTIVE_CHAT_SESSION_KEY);
      } catch {
        // The new conversation can still be started.
      }
    }
    setActiveId(id);
    if (historyOpen) closeHistory();
  }

  function updateDraft(id: string, text: string, error?: string) {
    setDrafts((current) => ({ ...current, [id]: { text, error } }));
  }

  async function send() {
    const question = draft?.text.trim();
    if (!question || controller.current || !ready) return;
    if (!(await requestConsent())) {
      updateDraft(activeId, question, "AI 复诊回顾会将问题和相关记录发送给 DeepSeek。未授权时，对话不会发送。");
      return;
    }

    const id = activeId || crypto.randomUUID();
    const next: Message[] = [...messages, { role: "user", content: question }];
    const request = new AbortController();
    controller.current = request;
    setActiveId(id);
    setPending({ id, content: question });
    updateDraft(activeId, "");

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: request.signal,
        body: JSON.stringify({
          messages: next.slice(-16).map(({ role, content }) => ({ role, content: content.slice(0, 6000) })),
          events: events.map(({ rawText, images, answers, ...event }) => event),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const result = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok) throw new Error(result.error ?? "AI 暂时无法回答。");
      if (typeof result.text !== "string") throw new Error("没有收到完整的回复，请重试。");

      const conversation: Conversation = {
        id,
        updatedAt: Date.now(),
        messages: [...next, { role: "assistant", content: result.text, sourceIds: result.sourceIds }],
      };
      try {
        const stored = readConversation(localStorage.getItem(CHAT_STORAGE_PREFIX + id));
        if (stored && stored.updatedAt !== active?.updatedAt) {
          conversation.id = crypto.randomUUID();
          setActiveId((current) => current === id ? conversation.id : current);
        }
        localStorage.setItem(CHAT_STORAGE_PREFIX + conversation.id, JSON.stringify(conversation));
        setHistoryError("");
      } catch {
        setHistoryError("此对话暂时无法保存，刷新页面后可能无法找回。");
      }
      setConversations((current) => replaceConversation(current, conversation.id, conversation));
    } catch (reason) {
      if (request.signal.aborted) return;
      updateDraft(id, question, reason instanceof Error ? reason.message : "发送失败，请重试。");
    } finally {
      if (!request.signal.aborted) setPending(null);
      if (controller.current === request) controller.current = null;
    }
  }

  function stopReading() {
    if (!pending) return;
    controller.current?.abort();
    controller.current = null;
    updateDraft(pending.id, pending.content);
    setPending(null);
    composer.current?.focus();
  }

  const visibleMessages: Message[] = waitingQuestion
    ? [...messages, { role: "user", content: waitingQuestion }]
    : messages;

  return (
    <section className="chat-page" aria-labelledby="chat-heading" onKeyDown={(event) => {
      if (historyOpen && event.key === "Escape") closeHistory();
    }}>
      {historyOpen && <button className="chat-history-backdrop" type="button" aria-label="收起对话历史" onClick={closeHistory} />}
      <aside id="chat-history" className={historyOpen ? "chat-sidebar chat-history-open" : "chat-sidebar"} aria-labelledby="chat-history-title">
        <div className="chat-sidebar-heading">
          <h2 id="chat-history-title">对话历史</h2>
          <button ref={historyClose} className="chat-sidebar-close" type="button" onClick={closeHistory} aria-label="关闭对话历史">
            <X size={17} aria-hidden />
          </button>
        </div>
        <button className="chat-new" type="button" onClick={() => switchConversation("")}>
          <Plus size={17} aria-hidden /> 新对话
        </button>
        <ul className="chat-sessions">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              <button type="button" aria-pressed={activeId === conversation.id} title={conversation.messages[0].content} onClick={() => switchConversation(conversation.id)}>
                <MessageSquareMore size={15} aria-hidden />
                <span>{conversation.messages[0].content}</span>
              </button>
            </li>
          ))}
        </ul>
        {!conversations.length && <p className="chat-history-status">还没有历史对话</p>}
        {historyError && <p className="chat-history-status" role="alert">{historyError}</p>}
      </aside>

      <div className="chat-workspace">
        <header className="chat-toolbar">
          <button ref={historyToggle} className="chat-history-toggle" type="button" aria-expanded={historyOpen} aria-controls="chat-history"
            aria-label="打开对话历史" onClick={() => setHistoryOpen(!historyOpen)}>
            <PanelLeft size={18} aria-hidden />
          </button>
          <h1 id="chat-heading">记录回顾</h1>
          <Link className="chat-records-link" href="/history">
            <BookOpen size={15} aria-hidden /> {ready ? events.length + " 条事件记录" : "查看事件记录"}
          </Link>
        </header>

        <div ref={thread} className="chat-scroll" role="log" aria-label="对话消息" aria-relevant="additions text">
          {visibleMessages.length ? (
            <div className="chat-flow">
              {visibleMessages.map((message, index) => (
                <div key={index} className={"chat-message chat-" + message.role}>
                  {message.role === "assistant" && <AssistantMark state="answered" />}
                  <div className="chat-bubble">
                    <span className="chat-author">{message.role === "assistant" ? "AI 记录助手" : "您"}</span>
                    <div className="chat-content">{message.content}</div>
                    {!!message.sourceIds?.length && (
                      <div className="chat-sources" aria-label="引用的事件记录">
                        {message.sourceIds.map((id) => {
                          const event = events.find((item) => item.id === id);
                          return event && (
                            <Link key={id} href={"/history?event=" + encodeURIComponent(id)}>
                              <BookOpen size={13} aria-hidden />{event.title}<ArrowUpRight size={12} aria-hidden />
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="chat-start">
              <AssistantMark state={assistantState} />
              <h2>从你的记录中寻找线索</h2>
              <p>可以比较发作频率、回看身体感受，或整理复诊想聊的事。</p>
              <div className="chat-prompts">
                {EXAMPLES.map(({ icon: Icon, text }) => (
                  <button type="button" key={text} disabled={!ready || !!pending} onClick={() => {
                    updateDraft(activeId, text);
                    composer.current?.focus();
                  }}>
                    <Icon size={16} strokeWidth={1.75} aria-hidden />
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <form className="chat-composer" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <div className="chat-assistant-status" role="status" aria-live="polite">
            <AssistantMark state={assistantState} />
            <span><strong>记录助手</strong><span>{assistantStatus}</span></span>
          </div>
          {draft?.error && <p className="form-error" role="alert">{draft.error}</p>}
          <div className="chat-input">
            <textarea ref={composer} aria-label="输入关于已有记录的问题" placeholder="询问关于已有记录的问题" value={draft?.text ?? ""} maxLength={1800} rows={2}
              readOnly={!!waitingQuestion} onChange={(event) => updateDraft(activeId, event.target.value)} onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send();
                }
              }}
            />
            {waitingQuestion ? (
              <button className="chat-send" type="button" aria-label="停止查阅" onClick={stopReading}>
                <Square size={15} fill="currentColor" aria-hidden />
              </button>
            ) : (
              <button className="chat-send" type="submit" aria-label="发送" disabled={!ready || !!pending || !draft?.text.trim()}>
                <ArrowUp size={18} aria-hidden />
              </button>
            )}
          </div>
          <p className="chat-privacy">
            对话保存在此浏览器。需要 AI 分析时，DeepSeek 会处理问题和相关记录。诊断和治疗请与医生讨论。
          </p>
        </form>
      </div>
    </section>
  );
}
