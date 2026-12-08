/** @type {import("next").NextConfig} */
const nextConfig = {
  redirects() {
    return [
      { source: "/demo", destination: "/history", permanent: true },
      { source: "/demo/chat", destination: "/chat", permanent: true },
    ];
  },
};

export default nextConfig;
