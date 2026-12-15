/** @type {import("next").NextConfig} */
const nextConfig = {
  // The Android APK build uses static export. Response headers are configured
  // by the hosting platform for the web deployment and are not part of the APK.
  output: process.env.NEXT_PUBLIC_STATIC_EXPORT === "1" ? "export" : undefined,
  async headers() {
    if (process.env.NEXT_PUBLIC_STATIC_EXPORT === "1") return [];
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), geolocation=(), microphone=(self)" },
        ...(process.env.NODE_ENV === "production"
          ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }]
          : []),
      ],
    }];
  },
  redirects() {
    return [
      { source: "/demo", destination: "/history", permanent: true },
      { source: "/demo/chat", destination: "/chat", permanent: true },
    ];
  },
};

export default nextConfig;
