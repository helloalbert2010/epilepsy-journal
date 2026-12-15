import {
  ArrowDownRight, ArrowLeft, ArrowRight, AudioLines, CalendarDays, Check,
  ChevronDown, ChevronRight, ClipboardList, Clock3, ImagePlus, Info,
  FileText, LoaderCircle, MessageSquareMore, Mic, ShieldCheck, PencilLine,
  Square, X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { useAiConsent } from "@/components/ai-consent";
import { EVENT_KIND_LABELS, type EventDraft, type EventRecord } from "@/lib/events";

type Answer = { question: string; answer: string };
type Source = Pick<EventRecord, "rawText" | "images" | "answers" | "aiAssisted">;
type Attachment = { id: string; file: File; preview: string; text?: string };

interface RecordScreenProps {
  onSave: (draft: EventDraft, source?: Source, files?: File[]) => Promise<void>;
  recentEvents: EventRecord[];
  ready: boolean;
  storageUnavailable: boolean;
  onOpenHistory: () => void;
}

const maxPhotos = 4;
const maxFileSize = 4_000_000;
const maxText = 8_000;
const recordingLimitSeconds = 29;
const audioPrivacy = "录音结束后会自动转成文字。";
const photoTypes = ["image/jpeg", "image/png", "image/webp"];
const detailFields = [
  ["before", "发作前"], ["during", "发作经过"], ["after", "发作后"],
  ["recovery", "恢复情况"], ["medication", "用药或处理"],
  ["injury", "受伤情况"], ["witness", "目击者或记录者"],
] as const;

async function mediaText(file: File, kind: "audio" | "image", signal?: AbortSignal) {
  const body = new FormData();
  body.set("file", file);
  body.set("kind", kind);
  const response = await fetch("/api/media", { method: "POST", body, signal });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || typeof result.text !== "string" || !result.text.trim()) {
    throw new Error(result.error || "暂时无法识别，请稍后重试。");
  }
  return result.text as string;
}

async function wavFile(recording: Blob) {
  const context = new AudioContext();
  try {
    const audio = await context.decodeAudioData(await recording.arrayBuffer());
    const sampleRate = 16_000;
    const samples = Math.min(Math.round(audio.duration * sampleRate), recordingLimitSeconds * sampleRate);
    const render = new OfflineAudioContext(1, samples, sampleRate);
    const source = render.createBufferSource();
    source.buffer = audio;
    source.connect(render.destination);
    source.start();
    const pcm = (await render.startRendering()).getChannelData(0);
    const bytes = new ArrayBuffer(44 + 2 * pcm.length);
    const view = new DataView(bytes);
    for (const [offset, label] of [[0, "RIFF"], [8, "WAVE"], [12, "fmt "], [36, "data"]] as const) {
      for (let i = 0; i < label.length; i += 1) view.setUint8(offset + i, label.charCodeAt(i));
    }
    view.setUint32(4, bytes.byteLength - 8, true);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    view.setUint32(40, 2 * pcm.length, true);
    pcm.forEach((value, i) => {
      const clamped = Math.min(1, Math.max(-1, value));
      view.setInt16(44 + i * 2, clamped * (clamped < 0 ? 32768 : 32767), true);
    });
    return new File([bytes], "episode-recording.wav", { type: "audio/wav" });
  } finally {
    await context.close();
  }
}

function recentDate(occurredAt: string | null) {
  if (!occurredAt) return "时间未记录";
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2}))?/.exec(occurredAt);
  if (!match) return "时间未记录";
  const [, , month, day, time] = match;
  return `${Number(month)}月${Number(day)}日${time ? ` ${time}` : ""}`;
}

export function RecordScreen({ onSave, recentEvents, ready, storageUnavailable, onOpenHistory }: RecordScreenProps) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [recording, setRecording] = useState<{ blob: Blob; url: string } | null>(null);
  const [recordingSeconds, setRecordingSeconds] = useState<number | null>(null);
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [followups, setFollowups] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<"record" | "audio" | "image" | "analyze" | "save" | null>(null);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  const [aiAssisted, setAiAssisted] = useState(false);
  const recorder = useRef<MediaRecorder | null>(null);
  const editedFields = useRef(new Set<keyof EventDraft>());
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<number | null>(null);
  const previews = useRef(new Set<string>());
  const mounted = useRef(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const homeFileInput = useRef<HTMLInputElement>(null);
  const review = useRef<HTMLElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const landingTitle = useRef<HTMLHeadingElement>(null);
  const editorTitle = useRef<HTMLHeadingElement>(null);
  const audioUrl = useRef<string | null>(null);
  const audioRequest = useRef<AbortController | null>(null);
  const { requestConsent } = useAiConsent();

  const descriptions = attachments.map((attachment) => attachment.text?.trim() || "").filter(Boolean);
  const pendingPhotos = attachments.some((attachment) => attachment.text === undefined);
  const isRecording = recordingSeconds !== null;
  const locked = !!busy || isRecording;

  useEffect(() => {
    mounted.current = true;
    const currentPreviews = previews.current;
    return () => {
      mounted.current = false;
      audioRequest.current?.abort();
      if (timer.current !== null) window.clearInterval(timer.current);
      if (recorder.current?.state === "recording") {
        recorder.current.onstop = null;
        recorder.current.stop();
      }
      stream.current?.getTracks().forEach((track) => track.stop());
      for (const url of currentPreviews) URL.revokeObjectURL(url);
      currentPreviews.clear();
      if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    };
  }, []);

  function moveToReview() {
    window.requestAnimationFrame(() => review.current?.focus({ preventScroll: false }));
  }

  function openEditor(mode: "audio" | "text") {
    setEditing(true);
    setStatus("");
    window.requestAnimationFrame(() => {
      if (draft) review.current?.focus();
      else if (mode === "audio") editorTitle.current?.focus();
      else textarea.current?.focus();
    });
    if (mode === "audio" && !draft && !recording) void startRecording();
  }

  function showHome() {
    setEditing(false);
    window.requestAnimationFrame(() => landingTitle.current?.focus());
  }

  function stopRecording() {
    if (recorder.current?.state === "recording") recorder.current.stop();
  }

  function clearRecording() {
    if (audioUrl.current) URL.revokeObjectURL(audioUrl.current);
    audioUrl.current = null;
    setRecording(null);
  }

  async function startRecording() {
    setError("");
    setStatus("");
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("当前浏览器无法启用麦克风。请用支持录音的浏览器访问 HTTPS 或本地地址，也可以直接输入文字。");
      return;
    }
    if (!(await requestConsent())) {
      setStatus("语音转写需先同意将录音发送给智谱。你仍可直接输入文字。");
      return;
    }
    setBusy("record");
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        input.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = input;
      const media = new MediaRecorder(input);
      const chunks: BlobPart[] = [];
      recorder.current = media;
      media.ondataavailable = ({ data }) => { if (data.size) chunks.push(data); };
      media.onstop = () => {
        if (timer.current !== null) window.clearInterval(timer.current);
        timer.current = null;
        input.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        if (!mounted.current) return;
        setRecordingSeconds(null);
        const captured = new Blob(chunks, { type: media.mimeType });
        if (captured.size === 0) {
          setError("本次录音没有捕捉到音频，请再试一次。");
          return;
        }
        clearRecording();
        const url = URL.createObjectURL(captured);
        audioUrl.current = url;
        setRecording({ blob: captured, url });
        void transcribe(captured);
      };
      media.onerror = () => {
        media.onstop = null;
        if (timer.current !== null) window.clearInterval(timer.current);
        timer.current = null;
        input.getTracks().forEach((track) => track.stop());
        stream.current = null;
        recorder.current = null;
        setRecordingSeconds(null);
        setError("录音中断，请再试一次。");
      };
      media.start();
      setRecordingSeconds(0);
      const start = performance.now();
      timer.current = window.setInterval(() => {
        const elapsed = Math.floor((performance.now() - start) / 1000);
        setRecordingSeconds(Math.min(elapsed, recordingLimitSeconds));
        if (elapsed >= recordingLimitSeconds) stopRecording();
      }, 250);
    } catch {
      stream.current?.getTracks().forEach((track) => track.stop());
      stream.current = null;
      if (mounted.current) setError("无法启动麦克风，请检查浏览器的麦克风权限或直接输入文字。");
    } finally {
      if (mounted.current) setBusy(null);
    }
  }

  async function transcribe(blob: Blob) {
    if (audioRequest.current) return;
    if (!(await requestConsent())) {
      setError("录音已保留在当前浏览器，未发送给智谱。你可以重新授权后转写，或直接输入文字。");
      return;
    }
    const request = new AbortController();
    audioRequest.current = request;
    setBusy("audio");
    setError("");
    try {
      const transcript = await mediaText(await wavFile(blob), "audio", request.signal);
      if (!mounted.current || request.signal.aborted) return;
      const combined = [text.trim(), transcript.trim()].filter(Boolean).join("\n");
      if (combined.length > maxText) throw new Error("合并后超出文字上限，请先缩短当前描述，再试一次。");
      setText(combined);
      setAiAssisted(true);
      clearRecording();
      setStatus("语音已转成文字，可以在描述里修改。");
    } catch (caught) {
      if (mounted.current && !request.signal.aborted) {
        setError(caught instanceof Error ? caught.message : "语音转写未完成，请重试。");
      }
    } finally {
      audioRequest.current = null;
      if (mounted.current && !request.signal.aborted) setBusy(null);
    }
  }

  function addPhotos(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    setStatus("");
    const next: Attachment[] = [];
    const selected = Array.from(event.target.files || []);
    event.target.value = "";
    for (const file of selected) {
      if (attachments.length + next.length >= maxPhotos) {
        setError(`一次记录最多添加 ${maxPhotos} 张图片。`);
        break;
      }
      if (!photoTypes.includes(file.type) || file.size > maxFileSize || file.size === 0) {
        setError("请选择 4 MB 以内的 JPG、PNG 或 WebP 图片。");
        continue;
      }
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      next.push({ id: crypto.randomUUID(), file, preview });
    }
    if (next.length) {
      setAttachments([...attachments, ...next]);
      if (!editing) {
        setEditing(true);
        window.requestAnimationFrame(() => editorTitle.current?.focus());
      }
    }
  }

  function removePhoto(attachment: Attachment) {
    URL.revokeObjectURL(attachment.preview);
    previews.current.delete(attachment.preview);
    setAttachments(attachments.filter(({ id }) => id !== attachment.id));
  }

  async function describePhotos() {
    if (!(await requestConsent())) {
      setStatus("图片会发送给智谱识别。你可以继续手动描述图片内容。");
      return;
    }
    setBusy("image");
    setError("");
    setStatus("");
    const pending = attachments.filter((attachment) => attachment.text === undefined);
    try {
      const results = await Promise.allSettled(pending.map(({ file }) => mediaText(file, "image")));
      setAttachments((current) => current.map((attachment) => {
        const index = pending.findIndex(({ id }) => id === attachment.id);
        const result = results[index];
        return result?.status === "fulfilled" ? { ...attachment, text: result.value } : attachment;
      }));
      const failure = results.find((item) => item.status === "rejected");
      if (failure?.status === "rejected") {
        setError(failure.reason instanceof Error ? failure.reason.message : "有图片未能识别，可以重试或移除。");
      } else {
        setAiAssisted(true);
        setStatus("图片已转换为文字描述。");
      }
    } finally {
      setBusy(null);
    }
  }

  async function analyze(nextAnswers: Answer[] = []) {
    if (!(await requestConsent())) {
      setStatus("AI 整理需先同意向 DeepSeek 发送相关文字。你仍可手动填写并保存。");
      return;
    }
    setBusy("analyze");
    setError("");
    setStatus("");
    try {
      const response = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text.trim(), images: descriptions, answers: nextAnswers,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.draft || !Array.isArray(result.questions)) {
        throw new Error(result.error || "暂时无法整理，可以重试或手动保存。");
      }
      setDraft((current) => {
        const reviewed = current && Object.fromEntries([...editedFields.current].map((field) => [field, current[field]]));
        return { ...result.draft, ...reviewed };
      });
      setQuestions(result.questions);
      setAnswers(nextAnswers);
      setFollowups({});
      setAiAssisted(true);
      moveToReview();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "整理未完成，请重试。");
    } finally {
      setBusy(null);
    }
  }

  function manualDraft() {
    setError("");
    setStatus("");
    setQuestions([]);
    setFollowups({});
    setAnswers([]);
    setDraft({
      title: "", kind: "unknown", occurredAt: null,
      durationSeconds: null, durationText: null, summary: text.trim().slice(0, 1000),
      before: null, during: null, after: null, recovery: null,
      medication: null, injury: null, witness: null, uncertainty: [],
    });
    moveToReview();
  }

  function updateDraft<K extends keyof EventDraft>(field: K, value: EventDraft[K]) {
    editedFields.current.add(field);
    setDraft((current) => current && { ...current, [field]: value });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!draft || !draft.title.trim() || locked) return;
    const uncertainty = draft.uncertainty.map((item) => item.trim()).filter(Boolean);
    if (uncertainty.length > 18 || uncertainty.some((item) => item.length > 300)) {
      setError("不确定的信息最多填写 18 项，每项最多 300 字。");
      return;
    }
    setError("");
    setBusy("save");
    try {
      const submittedAnswers = questions.flatMap((question) => followups[question]?.trim()
        ? [{ question, answer: followups[question].trim() }] : []);
      await onSave({ ...draft, title: draft.title.trim(), summary: draft.summary.trim(), uncertainty }, {
        rawText: text.trim() || undefined,
        images: descriptions.length ? descriptions : undefined,
        answers: answers.length || submittedAnswers.length ? [...answers, ...submittedAnswers] : undefined,
        aiAssisted,
      }, attachments.map(({ file }) => file));
      setDraft(null);
      setAiAssisted(false);
      editedFields.current.clear();
      setQuestions([]);
      setAnswers([]);
      setFollowups({});
      setText("");
      for (const url of previews.current) URL.revokeObjectURL(url);
      previews.current.clear();
      setAttachments([]);
      clearRecording();
      setStatus("这次经历已记下，可以在历史记录中回看。");
      showHome();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存未完成，请再试一次。");
    } finally {
      setBusy(null);
    }
  }

  if (!editing) {
    const hasUnfinishedRecord = !!(draft || text.trim() || attachments.length || recording);
    const personalEvents = recentEvents.filter((event) => !event.isSample);
    const showingExamples = ready && !storageUnavailable && !personalEvents.length && recentEvents.length > 0;
    const entries = (showingExamples ? recentEvents : personalEvents).slice(0, 3);

    return (
      <section className="record-home" aria-labelledby="record-title">
        <header className="record-home-heading">
          <h1 id="record-title" tabIndex={-1} ref={landingTitle}>我的健康轨迹</h1>
          <p>记下发作和身体不适，复诊时可以随时回看。</p>
        </header>

        {status && <p role="status" className="record-feedback record-feedback-status record-home-feedback"><Check aria-hidden size={16} />{status}</p>}
        {error && <p role="alert" className="record-feedback record-feedback-error record-home-feedback"><Info aria-hidden size={16} />{error}</p>}

        <div className="record-workspace-grid">
          <div className="record-workspace-main">
            <section className="record-current-task" aria-labelledby="current-task-heading">
              <h2 id="current-task-heading">{hasUnfinishedRecord ? "继续上次记录" : "记下这次发生的事"}</h2>
              <p>{draft ? "上次的内容还在，核对后即可保存。"
                : hasUnfinishedRecord ? "接着补充这条尚未保存的记录。"
                : "写下发生的时间、经过和恢复情况。"}</p>
              <button className="record-home-primary" type="button" onClick={() => openEditor("text")}>
                <PencilLine aria-hidden size={19} strokeWidth={1.9} />
                {hasUnfinishedRecord ? "继续记录" : "开始记录"}
              </button>
            </section>

            <section className="record-home-recent" aria-labelledby="home-recent-title">
              <div className="record-home-section-heading">
                <h2 id="home-recent-title">最近记录</h2>
                <Link href="/history">全部记录<ArrowRight aria-hidden size={16} /></Link>
              </div>
              {showingExamples && <p className="record-home-example-note">还没有个人记录。</p>}
              {ready && !storageUnavailable && entries.length > 0 ? (
                <ul className="record-home-entries">
                  {entries.map((event) => (
                    <li key={event.id}>
                      <Link className="record-home-entry" href={`/history?event=${encodeURIComponent(event.id)}`}>
                        <span className="record-home-entry-copy">
                          <strong>{event.title}</strong>
                          <span className="record-home-entry-meta">{[
                            EVENT_KIND_LABELS[event.kind],
                            event.durationText || (event.durationSeconds != null ? `${event.durationSeconds} 秒` : ""),
                            event.isSample ? "预置示例" : "已保存",
                            event.aiAssisted ? "AI 辅助整理" : "",
                          ].filter(Boolean).join(" · ")}</span>
                        </span>
                        {event.occurredAt
                          ? <time className="record-home-entry-date" dateTime={event.occurredAt}>{recentDate(event.occurredAt)}</time>
                          : <span className="record-home-entry-date">时间未记录</span>}
                        <ChevronRight aria-hidden size={17} />
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="record-home-empty" role="status">
                  {storageUnavailable ? "暂时无法显示最近记录。" : ready ? "保存后的记录会显示在这里。" : "正在读取本地记录…"}
                </p>
              )}
            </section>

            <section className="record-home-create" aria-labelledby="create-heading">
              <h2 id="create-heading">其他记录方式</h2>
              <div className="record-home-create-actions">
                <button className="record-home-secondary" type="button" onClick={() => openEditor("audio")}
                  disabled={!!draft} aria-describedby="home-audio-privacy">
                  <Mic aria-hidden size={17} />{recording ? "继续语音记录" : "语音记录"}
                </button>
                <button className="record-home-secondary" type="button" onClick={() => homeFileInput.current?.click()}
                  disabled={!!draft || attachments.length >= maxPhotos}>
                  <ImagePlus aria-hidden size={17} />添加照片
                </button>
                <input type="file" ref={homeFileInput} accept={photoTypes.join(",")} multiple onChange={addPhotos} hidden />
              </div>
              <p className="record-home-option-note" id="home-audio-privacy">{draft
                ? "继续核对记录，或返回描述后补充语音和照片。"
                : audioPrivacy}</p>
              {!draft && attachments.length >= maxPhotos && <p className="record-home-option-note">这条记录已添加 {maxPhotos} 张照片。</p>}
            </section>
          </div>

          <aside className="record-home-tools" aria-label="辅助工具">
            <h2>辅助工具</h2>
            <Link href="/history#history-calendar-heading" className="record-home-tool-link">
              <CalendarDays aria-hidden size={18} />
              <span><strong>记录日历</strong><small>按日期浏览经历</small></span>
              <ChevronRight aria-hidden size={17} />
            </Link>
            <Link href="/chat" className="record-home-tool-link">
              <MessageSquareMore aria-hidden size={18} />
              <span><strong>复诊回顾</strong><small>整理近期记录与问题</small></span>
              <ChevronRight aria-hidden size={17} />
            </Link>
            <details className="record-home-guide">
              <summary>记录小贴士<ChevronDown aria-hidden size={16} /></summary>
              <p>记下发作前后的状态、持续时间、用药或受伤情况。保存前可以核对和补充。</p>
            </details>
            <section className="record-home-emergency" aria-labelledby="home-emergency-title">
              <h3 id="home-emergency-title">紧急情况</h3>
              <p>如发作持续超过 5 分钟、连续发作且尚未恢复、呼吸困难或严重受伤，请立即拨打 120。</p>
            </section>
            <Link href="/privacy" className="record-home-privacy">隐私与数据处理说明<ArrowRight aria-hidden size={16} /></Link>
          </aside>
        </div>
      </section>
    );
  }

  return (
    <section className="record-page" aria-labelledby="record-title">
      <header className="record-page-heading">
        <button className="record-link record-back" type="button" onClick={showHome} disabled={locked}>
          <ArrowLeft aria-hidden size={16} />返回主页
        </button>
        <h1 id="record-title" tabIndex={-1} ref={editorTitle}>记下这次发生的事</h1>
        <p>把还记得的经过写下来，方便复诊时和医生一起回看。</p>
      </header>

      <div className="record-layout">
        <div className="record-workspace">
          {!draft ? (
            <div className="record-surface record-compose">
              <div className="record-card-heading">
                <span className="record-icon"><ClipboardList size={20} /></span>
                <div><h2>发生了什么？</h2><p>可以打字、口述，也可以加上相关照片。</p></div>
              </div>
              <label className="record-visually-hidden" htmlFor="event-description">事件描述</label>
              <div className="record-editor">
                <textarea
                  id="event-description" ref={textarea} value={text} maxLength={maxText}
                  placeholder="昨晚九点左右，我正坐在沙发上。家人说我突然叫不应，右手抖了大约一分钟。后来我有点困，过了十分钟才缓过来。"
                  onChange={(event) => { setText(event.target.value); setStatus(""); }}
                  disabled={locked}
                />
                <span className="record-length">{text.length.toLocaleString("zh-CN")} / {maxText.toLocaleString("zh-CN")}</span>
              </div>

              <div className="record-tools">
                <button className={`record-button record-tool ${isRecording ? "record-tool-live" : ""}`} type="button"
                  aria-describedby="editor-audio-privacy"
                  onClick={isRecording ? stopRecording : startRecording} disabled={!!busy || !!recording}>
                  {isRecording ? <Square size={15} /> : <Mic size={17} />}
                  {isRecording ? `结束录音 · 0:${String(recordingSeconds).padStart(2, "0")}` : busy === "record" ? "连接麦克风…" : "语音输入"}
                </button>
                <button type="button" className="record-button record-tool" onClick={() => fileInput.current?.click()}
                  disabled={locked || attachments.length >= maxPhotos}>
                  <ImagePlus size={18} />添加图片
                </button>
                <input className="record-visually-hidden" type="file" ref={fileInput}
                  accept={photoTypes.join(",")} multiple onChange={addPhotos} tabIndex={-1} />
              </div>
              <p className="record-privacy record-audio-privacy" id="editor-audio-privacy">{audioPrivacy}</p>

              {busy === "audio" && <p role="status" className="record-feedback record-feedback-status">
                <LoaderCircle className="record-spin" size={15} />正在将录音转成文字…
              </p>}

              {recording && busy !== "audio" && (
                <div className="record-audio">
                  <AudioLines size={19} />
                  <audio aria-label="预听本次录音" controls src={recording.url} />
                  <button className="record-button record-tool" type="button" onClick={() => void transcribe(recording.blob)} disabled={locked}>
                    重试转写
                  </button>
                  <button className="record-icon-button" type="button" aria-label="删除本段录音" onClick={clearRecording} disabled={locked}><X size={16} /></button>
                </div>
              )}

              {attachments.length > 0 && (
                <div className="record-photos">
                  {attachments.map((attachment) => (
                    <div className="record-photo" key={attachment.id}>
                      <div className="record-photo-preview" role="img" aria-label={attachment.file.name}
                        style={{ backgroundImage: `url(${JSON.stringify(attachment.preview)})` }} />
                      <div className="record-photo-details">
                        <strong>{attachment.file.name}</strong>
                        {attachment.text !== undefined ? (
                          <textarea aria-label={`${attachment.file.name} 的图片描述`} value={attachment.text} maxLength={4000} disabled={locked}
                            onChange={(event) => setAttachments((current) => current.map((item) => item.id === attachment.id
                              ? { ...item, text: event.target.value } : item))} />
                        ) : <span>等待识别</span>}
                      </div>
                      <button className="record-icon-button" type="button" onClick={() => removePhoto(attachment)}
                        aria-label={`移除 ${attachment.file.name}`} disabled={locked}><X size={16} /></button>
                    </div>
                  ))}
                  {pendingPhotos && (
                    <button className="record-button record-tool" type="button" onClick={describePhotos} disabled={locked}>
                      {busy === "image" ? <LoaderCircle className="record-spin" size={15} /> : <ImagePlus size={15} />}识别图片
                    </button>
                  )}
                </div>
              )}

              <div className="record-compose-footer">
                <button className="record-link" type="button" onClick={manualDraft} disabled={locked}>手动填写</button>
                <button className="record-button record-primary" type="button"
                  disabled={locked || pendingPhotos || (!text.trim() && !descriptions.length)} onClick={() => analyze()}>
                  {busy === "analyze" ? <LoaderCircle className="record-spin" size={18} /> : <ClipboardList size={18} />}
                  {busy === "analyze" ? "正在整理…" : "整理这段记录"}
                  {busy !== "analyze" && <ArrowRight size={17} />}
                </button>
              </div>
            </div>
          ) : (
            <section className="record-surface record-review" ref={review} tabIndex={-1} aria-labelledby="review-title">
              <button className="record-link record-back" type="button" disabled={locked} onClick={() => {
                setDraft(null);
                editedFields.current.clear();
                setQuestions([]);
                setAnswers([]);
                setFollowups({});
                setError("");
                window.requestAnimationFrame(() => textarea.current?.focus());
              }}><ArrowLeft size={16} />返回描述</button>
              <div className="record-card-heading">
                <span className="record-icon"><ClipboardList size={20} /></span>
                <div><h2 id="review-title">一起核对这次记录</h2><p>看看有没有需要补充的地方。记不清的细节可以留空。</p></div>
              </div>

              {questions.length > 0 && (
                <div className="record-followup">
                  <h3><MessageSquareMore size={17} />补充问题<span>选填</span></h3>
                  {questions.map((question) => (
                    <label key={question}>{question}
                      <input value={followups[question] || ""} placeholder="输入你记得的情况" maxLength={500} disabled={locked}
                        onChange={(event) => setFollowups({ ...followups, [question]: event.target.value })} />
                    </label>
                  ))}
                  <button className="record-button record-tool" type="button" disabled={locked || !Object.values(followups).some((answer) => answer.trim())}
                    onClick={() => analyze([...answers, ...questions.flatMap((question) => followups[question]?.trim()
                      ? [{ question, answer: followups[question].trim() }] : [])])}>
                    {busy === "analyze" ? <LoaderCircle className="record-spin" size={16} /> : <ClipboardList size={16} />}补充后重新整理
                  </button>
                </div>
              )}

              <form className="record-form" onSubmit={save}>
                <fieldset disabled={locked}>
                  <label>事件标题<input required value={draft.title} maxLength={160} placeholder="例如昨晚短暂叫不应"
                    onChange={(event) => updateDraft("title", event.target.value)} /></label>
                  <label>事件类别<select value={draft.kind} onChange={(event) => updateDraft("kind", event.target.value as EventDraft["kind"])}>
                    {Object.entries(EVENT_KIND_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select></label>
                  <label>发生日期<input type="date" value={draft.occurredAt?.slice(0, 10) || ""}
                    onChange={(event) => updateDraft("occurredAt", event.target.value ? `${event.target.value}${draft.occurredAt?.slice(10) || ""}` : null)} /></label>
                  <label>发生时间<input type="time" value={draft.occurredAt?.slice(11, 16) || ""} disabled={!draft.occurredAt}
                    onChange={(event) => updateDraft("occurredAt", `${draft.occurredAt?.slice(0, 10) || ""}${event.target.value ? `T${event.target.value}` : ""}`)} /></label>
                  <label>持续时间（秒，可估计）<input type="number" min={0} max={31536000} step="1" value={draft.durationSeconds ?? ""}
                    onChange={(event) => updateDraft("durationSeconds", event.target.value === "" ? null : Number(event.target.value))} /></label>
                  <label>时长补充说明<input value={draft.durationText || ""} maxLength={1200} placeholder="例如家属估计 1 至 2 分钟"
                    onChange={(event) => updateDraft("durationText", event.target.value || null)} /></label>
                  <label className="record-field-wide">事件摘要<textarea value={draft.summary} maxLength={2000} rows={3}
                    onChange={(event) => updateDraft("summary", event.target.value)} /></label>
                  <details className="record-field-wide record-more">
                    <summary>核对发作细节</summary>
                    <div className="record-detail-fields">
                      {detailFields.map(([field, label]) => (
                        <label key={field}>{label}<textarea value={draft[field] ?? ""} maxLength={1200} rows={2}
                          onChange={(event) => updateDraft(field, event.target.value.trim() ? event.target.value : null)} /></label>
                      ))}
                      <label>不确定的信息<textarea value={draft.uncertainty.join("\n")} maxLength={750} rows={2} placeholder="一行一项"
                        onChange={(event) => updateDraft("uncertainty", event.target.value.split("\n"))} /></label>
                    </div>
                  </details>
                </fieldset>
                <div className="record-compose-footer">
                  <button className="record-button record-primary" type="submit" disabled={locked || !draft.title.trim()}>
                    {busy === "save" ? <LoaderCircle className="record-spin" size={17} /> : <Check size={18} />}保存事件
                  </button>
                </div>
              </form>
            </section>
          )}

          {error && <p role="alert" className="record-feedback record-feedback-error"><Info size={16} />{error}</p>}
          {status && <p role="status" className="record-feedback record-feedback-status"><Check size={16} />{status}</p>}
          <p className="record-privacy"><ShieldCheck size={16} />图片识别会将图片发送给智谱，AI 整理会将相关文字发送给 DeepSeek。</p>
          {aiAssisted && <p className="record-ai-note">AI 辅助草稿，请核对后再保存。</p>}
        </div>

        <aside className="record-sidebar" aria-label="记事提示与近期事件">
          <section className="record-guide">
            <div className="record-guide-heading"><span className="record-icon"><Info size={19} /></span><h2>可以记些什么</h2></div>
            <ul>
              <li><Clock3 size={16} /><span>什么时候发生，大约持续多久</span></li>
              <li><ArrowDownRight size={16} /><span>先出现了什么，后来怎样恢复</span></li>
              <li><ClipboardList size={16} /><span>家人看到了什么，有没有受伤或用药</span></li>
            </ul>
          </section>
          <section className="record-surface record-recent">
            <div className="record-recent-heading"><h2>近期记录</h2><button className="record-link" type="button" onClick={onOpenHistory}>查看全部<ArrowRight size={14} /></button></div>
            {recentEvents.length ? (
              <ul>{recentEvents.slice(0, 3).map((event) => (
                <li key={event.id}><span className="record-recent-icon"><CalendarDays size={16} /></span>
                  <div>
                    <strong>{event.title}</strong>
                    <span>{recentDate(event.occurredAt)} · {EVENT_KIND_LABELS[event.kind]}{event.isSample && " · 预置示例"}</span>
                  </div>
                </li>
              ))}</ul>
            ) : (
              <div className="record-empty"><span className="record-icon"><CalendarDays size={20} /></span><p>还没有事件记录</p></div>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
