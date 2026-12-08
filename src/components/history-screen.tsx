"use client";

import Link from "next/link";
import {
  Activity, ArrowUpRight, CalendarDays, ChevronDown, CircleHelp, Clock3,
  FileText, HeartPulse, MessageCircle, Plus, ScanHeart, Search,
} from "lucide-react";
import { useEffect, useState } from "react";
import { EVENT_KIND_LABELS, eventKindSchema, type EventRecord } from "@/lib/events";
import { eventStore } from "@/lib/event-store";

export function displayDate(date: string | null) {
  if (!date) return "发生时间未记录";
  return date.replace("T", " ").replace(/^([0-9]{4})-([0-9]{2})-([0-9]{2})/, "$1年$2月$3日");
}

const FILTERS = ["all", ...eventKindSchema.options] as const;
const KIND_ICONS = {
  seizure: Activity,
  suspected_seizure: ScanHeart,
  discomfort: HeartPulse,
  unknown: CircleHelp,
};

export function HistoryScreen({ events, ready }: { events: EventRecord[]; ready: boolean }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [search, setSearch] = useState("");
  const [highlight, setHighlight] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const visible = events.filter((event) => {
    const matches = [event.title, event.summary, event.rawText].filter(Boolean).join(" ").toLocaleLowerCase();
    return (filter === "all" || event.kind === filter) && (!query || matches.includes(query));
  });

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
          <h1 id="history-heading">我的记录</h1>
          <p>回顾发作与身体不适，方便复诊时查阅。</p>
        </div>
        <div className="history-actions">
          <Link className="secondary-action" href="/chat"><MessageCircle size={15} aria-hidden />与 AI 对话</Link>
          <Link className="primary-action" href="/"><Plus size={16} aria-hidden />记一笔</Link>
        </div>
      </header>

      <div className={ready ? "history-layout" : "history-layout history-loading"}>
        {ready && <EventOverview events={events} />}
        <section className="history-results" aria-labelledby="history-results-heading">
          <div className="history-toolbar">
            <h2 id="history-results-heading">事件记录 {ready && <span>{visible.length} 条</span>}</h2>
            <label className="history-search">
              <Search size={18} aria-hidden />
              <input type="search" placeholder="搜索记录" aria-label="搜索事件记录" value={search} onChange={(event) => setSearch(event.target.value)} />
            </label>
          </div>
          <div className="history-filters" role="group" aria-label="按事件类型筛选">
            {FILTERS.map((kind) => (
              <button key={kind} type="button" aria-pressed={filter === kind} onClick={() => setFilter(kind)}>
                {kind === "all" ? "全部" : EVENT_KIND_LABELS[kind]}
              </button>
            ))}
          </div>

          {!ready ? <p className="loading-state" role="status">正在读取记录…</p> : visible.length ? (
            <ul className="event-list" role="list">
              {visible.map((event) => (
                <li key={event.id}><EventCard event={event} highlighted={event.id === highlight} /></li>
              ))}
            </ul>
          ) : (
            <div className="empty-panel">
              <span className="empty-icon"><FileText size={25} aria-hidden /></span>
              <h3>{events.length ? "没有找到符合条件的记录" : "这里还没有记录"}</h3>
              <p>{events.length ? "可以换个关键词，或选择其他事件类型。" : "准备好时，可以记下那次发作或身体不适。保存后就会出现在这里。"}</p>
              {!events.length && <Link className="secondary-action" href="/">开始记录 <ArrowUpRight size={15} aria-hidden /></Link>}
            </div>
          )}
        </section>
      </div>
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
      <div className="history-overview-heading">
        <span className="history-overview-icon"><CalendarDays size={22} strokeWidth={1.8} aria-hidden /></span>
        <div>
          <h2 id="history-overview-heading">记录概览</h2>
          {sampleCount > 0 && <p>其中 {sampleCount} 条为预置示例记录</p>}
        </div>
      </div>
      <div className="history-overview-context">
        <p className="history-total"><strong>{events.length}</strong><span>条记录</span></p>
        {first ? (
          <p className="history-period"><CalendarDays size={14} aria-hidden />
            <span className="history-period-dates">
              <span>{displayDate(first)}</span>
              {first !== last && <span>至 {displayDate(last)}</span>}
            </span>
          </p>
        ) : (
          <p className="history-period"><CalendarDays size={14} aria-hidden />还没有记录发生日期</p>
        )}
        {first && undatedCount > 0 && <p className="history-note">{undatedCount} 条未填写发生日期</p>}
      </div>
      <dl className="history-totals">
        {eventKindSchema.options.map((kind) => {
          const Icon = KIND_ICONS[kind];
          return (
            <div key={kind} className={`kind-${kind}`}>
              <dt><span className="history-total-icon"><Icon size={17} strokeWidth={1.8} aria-hidden /></span>{EVENT_KIND_LABELS[kind]}</dt>
              <dd>{totals[kind]}</dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}

function EventCard({ event, highlighted }: { event: EventRecord; highlighted: boolean }) {
  const [expanded, setExpanded] = useState(highlighted);
  const [photos, setPhotos] = useState<{ url: string; name: string }[]>([]);
  const [photoError, setPhotoError] = useState(false);
  const Icon = KIND_ICONS[event.kind];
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
    <article className={`event-card kind-${event.kind}${highlighted ? " event-highlight" : ""}`} id={`event-${event.id}`}>
      <div className="event-card-main">
        <span className="event-kind-icon"><Icon size={22} strokeWidth={1.8} aria-hidden /></span>
        <div className="event-content">
          <div className="event-badges">
            <span className="kind-badge">{EVENT_KIND_LABELS[event.kind]}</span>
            {event.isSample && <span className="event-sample">预置示例</span>}
          </div>
          <h3>{event.title}</h3>
          <p className="event-summary">{event.summary}</p>
          <div className="event-metadata">
            <span className="event-date"><CalendarDays size={15} aria-hidden />{displayDate(event.occurredAt)}</span>
            {(event.durationText || event.durationSeconds !== null) && (
              <span className="event-duration"><Clock3 size={15} aria-hidden />持续 {event.durationText || `${event.durationSeconds} 秒`}</span>
            )}
          </div>
        </div>
        <button className="event-expand" type="button" aria-expanded={expanded}
          aria-controls={expanded ? `event-details-${event.id}` : undefined} onClick={() => setExpanded(!expanded)}>
          {expanded ? "收起详情" : "查看详情"} <ChevronDown size={16} aria-hidden />
        </button>
      </div>
      {expanded && (
        <div className="event-detail" id={`event-details-${event.id}`}>
          {details.length > 0 && <dl>{details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
          {event.uncertainty.length > 0 && <section><h4>待确认信息</h4><ul>{event.uncertainty.map((item, index) => <li key={index}>{item}</li>)}</ul></section>}
          {photoError && <p role="status">无法读取本机附件。</p>}
          {!!photos.length && <section><h4>图片附件</h4><div className="event-photos">{photos.map(({ name, url }) => (
            <a key={url} href={url} target="_blank" rel="noreferrer" aria-label={`打开附件 ${name}`}>
              {/* Browser-local object URLs cannot be served through Next's image optimizer. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={name} loading="lazy" />
            </a>
          ))}</div></section>}
          {!!event.images?.length && <section><h4>图片描述</h4><ul>{event.images.map((image, index) => <li key={index}>{image}</li>)}</ul></section>}
          {!!event.answers?.length && <section><h4>补充问答</h4><dl>{event.answers.map(({ question, answer }, index) => <div key={index}><dt>{question}</dt><dd>{answer}</dd></div>)}</dl></section>}
          {event.rawText && <section><h4>原始记录</h4><p>{event.rawText}</p></section>}
        </div>
      )}
    </article>
  );
}
