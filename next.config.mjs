/** @type {import("next").NextConfig} */
const nextConfig = {
  // The web app runs fully locally: npm run dev / npm run start work with no
  // API keys — the recording (text), history, and chat statistical paths work
  // offline; model-backed endpoints respond with a clear "not configured"
  // message. The Android APK build (scripts/export-static.mjs + android/)
  // uses `NEXT_PUBLIC_STATIC_EXPORT=1` to produce the WebView shell.
  output: process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" ? "export" : undefined,
  redirects() {
    return [
      { source: "/demo", destination: "/history", permanent: true },
      { source: "/demo/chat", destination: "/chat", permanent: true },
    ];
  },
};

export default nextConfig;
