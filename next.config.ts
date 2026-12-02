import type { NextConfig } from "next";

// Bütün sayfalar oturuma ve anlık veriye bağlı; önbelleklenecek kabuk yok.
const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  headers: async () => [{
    source: "/:path*",
    headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
    ],
  }],
};

export default nextConfig;
