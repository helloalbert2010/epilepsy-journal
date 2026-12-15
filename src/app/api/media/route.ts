import { describeImage, ProviderError, transcribeAudio } from "@/lib/providers";
import { guardApiRequest } from "@/lib/api-guard";

export const runtime = "nodejs";
export const maxDuration = 120;

const maxUploadSize = 4 * 1024 * 1024;
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function imageType(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(pngSignature)) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return "image/webp";
  }
  return null;
}

function audioType(bytes: Buffer) {
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WAVE") {
    return { extension: "wav", mimeType: "audio/wav" } as const;
  }
  if (bytes.toString("ascii", 0, 3) === "ID3" || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0)) {
    return { extension: "mp3", mimeType: "audio/mpeg" } as const;
  }
  return null;
}

function mediaError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const blocked = guardApiRequest(request, "media", 8, 60_000, maxUploadSize + 16_384);
  if (blocked) return blocked;
  if (Number(request.headers.get("content-length")) > maxUploadSize + 16_384) {
    return mediaError("单个文件最大为 4 MB。", 413);
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return mediaError("无法读取上传的文件。", 400);
  }

  const file = form.get("file");
  const kind = form.get("kind");
  if (!(file instanceof File) || !file.size || (kind !== "image" && kind !== "audio")) {
    return mediaError("请选择图片或录音。", 400);
  }
  if (file.size > maxUploadSize) {
    return mediaError("单个文件最大为 4 MB。", 413);
  }

  const contents = await file.arrayBuffer();
  const bytes = Buffer.from(contents);
  try {
    if (kind === "image") {
      const mimeType = imageType(bytes);
      if (!mimeType) return mediaError("请上传 JPG、PNG 或 WebP 图片。", 415);
      const imageUrl = `data:${mimeType};base64,${bytes.toString("base64")}`;
      return Response.json(await describeImage(imageUrl));
    }

    const audio = audioType(bytes);
    if (!audio) return mediaError("请上传 WAV 或 MP3 录音，每段最长 30 秒。", 415);
    const normalizedFile = new Blob([contents], { type: audio.mimeType });
    return Response.json(await transcribeAudio(normalizedFile, audio.extension));
  } catch (error) {
    if (error instanceof ProviderError) return mediaError(error.message, error.status);
    return mediaError("暂时无法识别文件，请重试。", 502);
  }
}
