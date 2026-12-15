type RateLimitEntry = { count: number; resetAt: number };

const requests = new Map<string, RateLimitEntry>();
let lastCleanup = 0;

function limitedResponse(retryAfter: number) {
  return Response.json(
    { error: "请求过于频繁，请稍后再试。" },
    {
      status: 429,
      headers: {
        "Cache-Control": "no-store",
        "Retry-After": String(retryAfter),
      },
    },
  );
}

export function guardApiRequest(request: Request, route: string, limit: number, intervalMs = 60_000, maxBytes = 512 * 1024) {
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return Response.json({ error: "请求内容过大，请缩短文本或减少记录数量。" }, { status: 413 });
  }

  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return Response.json({ error: "请求来源无效，请从我的健康轨迹页面重试。" }, { status: 403 });
  }

  const now = Date.now();
  if (now - lastCleanup > intervalMs) {
    for (const [key, entry] of requests) {
      if (entry.resetAt <= now) requests.delete(key);
    }
    lastCleanup = now;
  }

  const address = request.headers.get("x-real-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",", 1)[0]?.trim()
    ?? "local";
  const key = `${route}:${address}`;
  const entry = requests.get(key);
  if (!entry || entry.resetAt <= now) {
    requests.set(key, { count: 1, resetAt: now + intervalMs });
    return null;
  }
  if (entry.count >= limit) {
    return limitedResponse(Math.max(1, Math.ceil((entry.resetAt - now) / 1000)));
  }

  entry.count += 1;
  return null;
}
