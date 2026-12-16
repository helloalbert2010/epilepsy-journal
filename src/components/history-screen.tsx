"use client";

import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, CalendarDays, ChevronDown, Clock3, Download, FileText, MessageCircle, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { EVENT_KIND_LABELS, eventCalendarDay, eventKindSchema, type EventRecord } from "@/lib/events";
import { eventStore } from "@/lib/event-store";
import { CHAT_STORAGE_PREFIX } from "@/lib/browser-data";

export function displayDate(date: string | null) {
  if (!date) return "发生时间未记录";
  return date.replace("T", " ").replace(/^([0-9]{4})-([0-9]{2})-([0-9]{2})/, "$1年$2月$3日");
}

const FILTERS = ["all", ...eventKindSchema.options] as const;
const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];

function dayKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function monthLabel(date: Date) {
  return new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long" }).format(date);
}

interface HistoryScreenProps {
  events: EventRecord[];
  ready: boolean;
  onDelete: (id: string) => Promise<void>;
  onDeleteUserRecords: () => Promise<void>;
}

function fileDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === "string" ? resolve(reader.result) : reject(new Error("无法读取附件"));
    reader.onerror = () => reject(reader.error ?? new Error("无法读取附件"));
    reader.readAsDataURL(file);
  });
}

export function HistoryScreen({ events, ready, onDelete, onDeleteUserRecords }: HistoryScreenProps) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [search, setSearch] = useState("");
  const [month, setMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [highlight, setHighlight] = useState("");
  const [actionError, setActionError] = useState("");
  const [exporting, setExporting] = useState(false);
  const calendar = useRef<HTMLDetailsElement>(null);
  const userEvents = events.filter((event) => !event.isSample);
  const query = search.trim().toLocaleLowerCase();
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const countsByDay = useMemo(() => {
    const counts = new Map<string, number>();
    for (const event of events) {
      const day = eventCalendarDay(event.occurredAt, timeZone);
      if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
    }
    return counts;
  }, [events, timeZone]);
  const calendarDays = useMemo(() => {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const leadingDays = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
    return Array.from({ length: cellCount }, (_, index) => {
      const day = index - leadingDays + 1;
      return day > 0 && day <= daysInMonth ? day : null;
    });
  }, [month]);
  const visible = events.filter((event) => {
    const matches = [event.title, event.summary, event.rawText].filter(Boolean).join(" ").toLocaleLowerCase();
    const eventDay = eventCalendarDay(event.occurredAt, timeZone);
    return (filter === "all" || event.kind === filter)
      && (!query || matches.includes(query))
      && (!selectedDay || eventDay === selectedDay);
  });

  function changeMonth(offset: number) {
    setMonth((current) => new Date(current.getFullYear(), current.getMonth() + offset, 1));
    setSelectedDay(null);
  }

  function showCurrentMonth() {
    const now = new Date();
    setMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setSelectedDay(null);
  }

  async function exportRecords() {
    if (!userEvents.length || exporting) return;
    setExporting(true);
    setActionError("");
    try {
      const records = await Promise.all(userEvents.map(async (event) => ({
        ...event,
        attachments: await Promise.all((await eventStore.photos(event.id)).map(async (file) => ({
          name: file.name,
          type: file.type,
          dataUrl: await fileDataUrl(file),
        }))),
      })));
      const conversations: { key: string; data: string | null }[] = [];
      for (let index = 0; index < localStorage.length; index += 1) {
        const key = localStorage.key(index);
        if (key?.startsWith(CHAT_STORAGE_PREFIX)) conversations.push({ key, data: localStorage.getItem(key) });
      }
      const blob = new Blob([JSON.stringify({ format: "EpilepsyCare export v1", exportedAt: new Date().toISOString(), records, conversations }, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `health-notes-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setActionError("导出未完成，请检查浏览器是否允许读取本地附件后重试。");
    } finally {
      setExporting(false);
    }
  }

  async function removeRecord(event: EventRecord) {
    if (event.isSample || !window.confirm("删除这条保存在此浏览器的记录及其图片附件？此操作无法撤销。")) return;
    setActionError("");
    try {
      await onDelete(event.id);
    } catch {
      setActionError("记录未能删除，请重试。");
    }
  }

  async function removeAllUserRecords() {
    if (!userEvents.length || !window.confirm(`删除此浏览器中的 ${userEvents.length} 条本人记录、图片附件和 AI 对话？演示数据会保留，此操作无法撤销。`)) return;
    setActionError("");
    try {
      await onDeleteUserRecords();
    } catch {
      setActionError("记录未能全部删除，请重试。");
    }
  }

  useEffect(() => {
    function openCalendarFromLink() {
      if (window.location.hash === "#history-calendar-heading" && calendar.current) calendar.current.open = true;
    }
    openCalendarFromLink();
    window.addEventListener("hashchange", openCalendarFromLink);
    return () => window.removeEventListener("hashchange", openCalendarFromLink);
  }, []);

  useEffect(() => {
    function readCitation() {
      const id = new URLSearchParams(window.location.search).get("event") ?? "";
      setHighlight(id);
      if (id) {
        setFilter("all");
        setSearch("");
      }
    }
    readCitation();
    window.addEventListener("popstate", readCitation);
    return () => window.removeEventListener("popstate", readCitation);
  }, []);

  useEffect(() => {
    if (!highlight || !ready) return;
    const frame = window.requestAnimationFrame(() => {
      document.getElementById(`event-${highlight}`)?.scrollIntoView({ block: "center" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [highlight, ready]);

  return (
    <section className="history-screen" aria-labelledby="history-heading">
      <header className="page-heading history-heading">
        <div>
          <h1 id="history-heading">历史记录</h1>
          <p>回看记下的发作和身体不适，复诊时也方便翻看。</p>
        </div>
        <div className="history-actions">
          <button className="secondary-action" type="button" onClick={exportRecords} disabled={!userEvents.length || exporting}>
            <Download size={15} aria-hidden />{exporting ? "正在导出…" : "导出本人记录"}
          </button>
          <button className="secondary-action history-delete-all" type="button" onClick={removeAllUserRecords} disabled={!userEvents.length}>
            删除本人记录
          </button>
          <Link className="secondary-action" href="/chat"><MessageCircle size={15} aria-hidden />健康回顾</Link>
          <Link className="primary-action" href="/"><Plus size={16} aria-hidden />记一笔</Link>
        </div>
      </header>

      <p className="history-data-rights">记录、图片附件和 AI 对话保存在此浏览器。导出文件包含本人记录、图片原件和对话，请妥善保管；演示数据不会导出或删除。</p>
      {actionError && <p className="history-action-error" role="alert">{actionError}</p>}

      {ready && <EventOverview events={events} />}

      <div className="history-toolbar">
        <div className="filter-row" role="group" aria-label="按事件类型筛选">
          {FILTERS.map((kind) => (
            <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
              {kind === "all" ? "全部" : EVENT_KIND_LABELS[kind]}
            </button>
          ))}
        </div>
        <label className="input-surface history-search"><Search size={17} aria-hidden /><input type="search" placeholder="搜索记录" aria-label="搜索事件记录" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      </div>

      <details className="history-calendar" ref={calendar}>
        <summary id="history-calendar-heading">
          <CalendarDays size={17} aria-hidden />
          <span>{selectedDay ? displayDate(selectedDay) : "按日期查看"}</span>
          {selectedDay && <small>{countsByDay.get(selectedDay) ?? 0} 条记录</small>}
          <ChevronDown size={16} aria-hidden />
        </summary>
        <div className="history-calendar-heading">
          <div className="history-calendar-controls">
            <button type="button" onClick={() => changeMonth(-1)} aria-label="上一个月"><ArrowLeft size={17} aria-hidden /></button>
            <strong aria-live="polite">{monthLabel(month)}</strong>
            <button type="button" onClick={() => changeMonth(1)} aria-label="下一个月"><ArrowRight size={17} aria-hidden /></button>
            <button className="history-calendar-today" type="button" onClick={showCurrentMonth}>本月</button>
          </div>
        </div>
        <div className="history-calendar-grid" role="grid" aria-label={`${monthLabel(month)}日历`}>
          {WEEKDAYS.map((weekday) => <span className="history-calendar-weekday" role="columnheader" key={weekday}>{weekday}</span>)}
          {calendarDays.map((day, index) => {
            if (day === null) return <span className="history-calendar-empty" role="gridcell" aria-hidden="true" key={`empty-${index}`} />;
            const date = dayKey(month.getFullYear(), month.getMonth(), day);
            const count = countsByDay.get(date) ?? 0;
            const selected = selectedDay === date;
            return (
              <button
                className={`history-calendar-day${count ? " has-events" : ""}${selected ? " selected" : ""}`}
                type="button"
                role="gridcell"
                aria-pressed={selected}
                aria-label={`${date}${count ? `，${count} 条记录` : "，没有记录"}`}
                key={date}
                onClick={() => setSelectedDay(selected ? null : date)}
              >
                <span>{day}</span>
                {count > 0 && <small>{count}</small>}
              </button>
            );
          })}
        </div>
        {selectedDay && <button className="history-calendar-clear" type="button" onClick={() => setSelectedDay(null)}>清除日期筛选</button>}
      </details>

      {!ready ? <p className="loading-state" role="status">正在读取记录…</p> : visible.length ? (
        <div className="divided-list event-grid">
          {visible.map((event) => <EventCard key={event.id} event={event} highlighted={event.id === highlight} onDelete={() => void removeRecord(event)} />)}
        </div>
      ) : (
        <div className="empty-panel">
          <span className="empty-icon"><FileText size={25} aria-hidden /></span>
          <h2>{events.length ? "没有找到符合条件的记录" : "这里还没有记录"}</h2>
          <p>{events.length ? "可以调整日期、关键词或事件类型筛选。" : "准备好时，可以记下那次发作或身体不适。保存后就会出现在这里。"}</p>
          {!events.length && <Link className="secondary-action" href="/">开始记录 <ArrowUpRight size={15} aria-hidden /></Link>}
        </div>
      )}
    </section>
  );
}

function EventOverview({ events }: { events: EventRecord[] }) {
  const totals = { seizure: 0, suspected_seizure: 0, discomfort: 0, unknown: 0 };
  let first = "";
  let last = "";
  let sampleCount = 0;
  let undatedCount = 0;

  for (const event of events) {
    totals[event.kind] += 1;
    if (event.isSample) sampleCount += 1;
    const day = event.occurredAt?.slice(0, 10);
    if (day) {
      if (!first || day < first) first = day;
      if (!last || day > last) last = day;
    } else {
      undatedCount += 1;
    }
  }

  return (
    <section className="history-overview" aria-labelledby="history-overview-heading">
      <div className="history-overview-context">
        <h2 id="history-overview-heading">记录概览 <span>共 {events.length} 条</span></h2>
        {first ? (
          <p className="history-period"><CalendarDays size={14} aria-hidden />
            <span>
              {first === last ? displayDate(first) : `${displayDate(first)} 至 ${displayDate(last)}`}
              {undatedCount > 0 && ` · ${undatedCount} 条未填写发生日期`}
            </span>
          </p>
        ) : (
          <p className="history-period"><CalendarDays size={14} aria-hidden />还没有记录发生日期</p>
        )}
        {sampleCount > 0 && <p className="history-sample-note">其中 {sampleCount} 条为演示记录</p>}
      </div>
      <dl className="history-totals">
        {eventKindSchema.options.map((kind) => (
          <div key={kind}><dt>{EVENT_KIND_LABELS[kind]}</dt><dd>{totals[kind]}</dd></div>
        ))}
      </dl>
    </section>
  );
}

function EventCard({ event, highlighted, onDelete }: { event: EventRecord; highlighted: boolean; onDelete: () => void }) {
  const [expanded, setExpanded] = useState(highlighted);
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([]);
  const [photoError, setPhotoError] = useState(false);
  const details = [
    ["发作前", event.before], ["发作中", event.during], ["发作后", event.after],
    ["恢复情况", event.recovery], ["用药情况", event.medication], ["受伤情况", event.injury],
    ["记录者或目击者", event.witness],
  ].filter(([, value]) => value);

  useEffect(() => {
    if (highlighted) setExpanded(true);
  }, [highlighted]);

  useEffect(() => {
    if (!expanded) return;
    let active = true;
    let urls: string[] = [];
    eventStore.photos(event.id).then((files) => {
      if (!active) return;
      urls = files.map((file) => URL.createObjectURL(file));
      setPhotos(files.map((file, index) => ({ name: file.name, url: urls[index] })));
      setPhotoError(false);
    }).catch(() => { if (active) setPhotoError(true); });
    return () => {
      active = false;
      urls.forEach((url) => URL.revokeObjectURL(url));
      setPhotos([]);
    };
  }, [expanded, event.id]);

  return (
    <article className={`event-card ${highlighted ? "event-highlight" : ""}`} id={`event-${event.id}`}>
      <div className="event-card-top">
        <div className="event-badges">
          <span className={`kind-badge kind-${event.kind}`}>{EVENT_KIND_LABELS[event.kind]}</span>
          {event.isSample && <span className="event-sample">演示数据</span>}
          {!event.isSample && <span className="event-sample">本人记录</span>}
          {event.aiAssisted && <span className="event-ai-assisted">AI 辅助整理</span>}
        </div>
        <div className="event-date-actions">
          <span className="event-date"><CalendarDays size={14} aria-hidden /> {displayDate(event.occurredAt)}</span>
          {!event.isSample && <button className="event-delete" type="button" onClick={onDelete} aria-label={`删除记录：${event.title}`}><Trash2 size={15} aria-hidden />删除</button>}
        </div>
      </div>
      <h2>{event.title}</h2>
      <p className="event-summary">{event.summary}</p>
      {(event.durationText || event.durationSeconds !== null) && (
        <p className="event-duration"><Clock3 size={15} aria-hidden /> 持续 {event.durationText || `${event.durationSeconds} 秒`}</p>
      )}
      <button className="event-expand" type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "收起详情" : "查看详情"} <ChevronDown size={16} aria-hidden />
      </button>
      {expanded && (
        <div className="event-detail">
          {details.length > 0 && <dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
          {event.uncertainty.length > 0 && <section><h3>待确认信息</h3><ul>{event.uncertainty.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
          {photoError && <p role="status">无法读取本机附件。</p>}
          {!!photos.length && <section><h3>图片附件</h3><div className="event-photos">{photos.map(({ name, url }) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" aria-label={`打开附件 ${name}`}>
              {/* Browser-local object URLs cannot be served through Next's image optimizer. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={name} loading="lazy" />
            </a>
          ))}</div></section>}
          {!!event.images?.length && <section><h3>图片描述</h3><ul>{event.images.map((image, index) => <li key={index}>{image}</li>)}</ul></section>}
          {!!event.answers?.length && <section><h3>补充问答</h3><dl>{event.answers.map(({ question, answer }, index) => <div key={index}><dt>{question}</dt><dd>{answer}</dd></div>)}</dl></section>}
          {event.rawText && <section><h3>原始记录</h3><p>{event.rawText}</p></section>}
        </div>
      )}
    </article>
  );
}
