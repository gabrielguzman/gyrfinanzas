import type { NextConfig } from "next";

// La web llama a /api/... y Next lo reenvía a la API. Así todo sale del mismo
// origen: sin CORS y funciona igual desde la compu o desde el celu.
const API_URL = process.env.API_URL || `http://127.0.0.1:${process.env.API_PORT || 8000}`;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // En la imagen de Docker se compila «standalone» (servidor mínimo, sin node_modules completos).
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // La demo usa otra carpeta de compilación para poder correr junto a la app real.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  async headers() {
    const prod = process.env.NODE_ENV === "production";
    const csp = ["default-src 'self'", "base-uri 'self'", "object-src 'none'", "frame-ancestors 'none'", "form-action 'self'", "img-src 'self' data: blob:", "font-src 'self'", "style-src 'self' 'unsafe-inline'", `script-src 'self' 'unsafe-inline'${prod ? "" : " 'unsafe-eval'"}`, `connect-src 'self'${prod ? "" : " ws: wss:"}`, "worker-src 'self'"].join("; ");
    return [
      { source: "/:path*", headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
        ...(prod ? [{ key: "Strict-Transport-Security", value: "max-age=31536000" }] : []),
      ] },
      { source: "/api/:path*", headers: [{ key: "Cache-Control", value: "no-store" }] },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
    ];
  },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_URL}/:path*` }];
  },
};

export default nextConfig;
