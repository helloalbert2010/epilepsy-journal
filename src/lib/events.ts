import { z } from "zod";

export const eventKindSchema = z.enum(["seizure", "suspected_seizure", "discomfort", "unknown"]);
export type EventKind = z.infer<typeof eventKindSchema>;

export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  seizure: "自报癫痫发作",
  suspected_seizure: "疑似发作",
  discomfort: "身体不适",
  unknown: "类型待确认",
};

const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const occurrencePattern = /^\d{4}-\d{2}-\d{2}(?:T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)?)?$/;

export function isCalendarDay(value: string): boolean {
  if (!dayPattern.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const calendarDaySchema = z.string().refine(isCalendarDay);

const occurrenceSchema = z.string().refine((value) => (
  occurrencePattern.test(value) && isCalendarDay(value.slice(0, 10))
));

const detail = z.string().trim().max(1200).nullable();

export const eventDraftSchema = z.object({
  title: z.string().trim().min(1).max(160),
  kind: eventKindSchema,
  occurredAt: occurrenceSchema.nullable(),
  durationSeconds: z.number().int().min(0).max(31536000).nullable(),
  durationText: detail,
  summary: z.string().trim().max(2000),
  before: detail,
  during: detail,
  after: detail,
  recovery: detail,
  medication: detail,
  injury: detail,
  witness: detail,
  uncertainty: z.array(z.string().trim().min(1).max(300)).max(18),
});

export const answerSchema = z.object({
  question: z.string().trim().min(1).max(300),
  answer: z.string().trim().min(1).max(2000),
});

export const imageDescriptionsSchema = z.array(z.string().trim().min(1).max(4000)).max(8);

export const eventRecordSchema = eventDraftSchema.extend({
  id: z.string().trim().min(1).max(160),
  createdAt: z.string().datetime({ offset: true }),
  isSample: z.boolean().optional(),
  aiAssisted: z.boolean().optional(),
  rawText: z.string().max(12000).optional(),
  images: imageDescriptionsSchema.optional(),
  answers: z.array(answerSchema).max(12).optional(),
});

export type EventDraft = z.infer<typeof eventDraftSchema>;
export type EventRecord = z.infer<typeof eventRecordSchema>;

export function timeZoneOrDefault(value: string | undefined): string {
  if (value) {
    try {
      return new Intl.DateTimeFormat("zh-CN", { timeZone: value }).resolvedOptions().timeZone;
    } catch {
      // The default applies when the browser has no valid timezone to supply.
    }
  }
  return "Asia/Shanghai";
}

export function localCalendarDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(date);
}

export function eventCalendarDay(value: string | null, timeZone: string): string | null {
  if (!value) return null;
  if (!/(?:Z|[+-]\d{2}:\d{2})$/.test(value)) return value.slice(0, 10);
  return localCalendarDay(new Date(value), timeZone);
}
