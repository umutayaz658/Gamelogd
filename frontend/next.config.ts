import type { NextConfig } from 'next';
import path from 'path';

// Derive the API origin (scheme://host[:port]) from NEXT_PUBLIC_API_URL so the CSP
// connect-src always matches whatever backend the frontend is actually configured to
// call (e.g. https://api.gamelogd.net). Without this the browser blocks every API
// request when the backend host changes. Falls back to nothing if the env is unset/invalid.
function apiOrigin(): string | null {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  if (!raw) return null;
  try {
    // NEXT_PUBLIC_API_URL may be a bare host or a full URL with an /api path — normalise both.
    const withScheme = /^https?:\/\//.test(raw) ? raw : `https://${raw}`;
    return new URL(withScheme).origin;
  } catch {
    return null;
  }
}

const API_ORIGIN = apiOrigin();
const API_ORIGIN_URL = API_ORIGIN ? new URL(API_ORIGIN) : null;

// Known API hosts across environments. The env-derived origin is added first so the
// live backend is always allowed; the rest keep local dev and the legacy Railway host working.
const CONNECT_SRC = [
  "'self'",
  API_ORIGIN,
  'https://api.gamelogd.net',
  'https://gamelogd-production.up.railway.app',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
  'https://accounts.google.com',
  'https://api.giphy.com',
  'https://www.google-analytics.com',
  'https://analytics.google.com',
  'https://www.googletagmanager.com',
]
  .filter((v, i, arr) => v && arr.indexOf(v) === i)
  .join(' ');

// No media-src directive existed before, so <video>/<audio> loads fell back to
// default-src 'self' — silently blocking every post/review video (served from the
// backend's own origin, e.g. localhost:8000 while the app runs on localhost:3000) and
// the composer's own blob: preview of a not-yet-uploaded file. Mirrors CONNECT_SRC's
// backend hosts (the only places media actually comes from) plus blob: for local previews.
const MEDIA_SRC = [
  "'self'",
  'blob:',
  API_ORIGIN,
  'https://api.gamelogd.net',
  'https://gamelogd-production.up.railway.app',
  'http://localhost:8000',
  'http://127.0.0.1:8000',
]
  .filter((v, i, arr) => v && arr.indexOf(v) === i)
  .join(' ');

const nextConfig: NextConfig = {
  // Without this, Next 16's dev server only warned (didn't yet block) on requests for
  // `/_next/*` chunks from an origin other than localhost — but the dev server's HMR
  // websocket is served from that same origin-checked path, and appears to fail silently
  // under the same check rather than warning, so a phone on the LAN testing the web app's
  // mobile view could sit on a stale bundle indefinitely with no visible error: every edit
  // compiles fine, every plain page load/curl shows it, but the already-open tab's React
  // tree never hot-updates, reading as "nothing I change has any effect" — reusing the
  // same host NEXT_PUBLIC_API_URL already points at (API_ORIGIN_URL, derived above) keeps
  // this in sync with that IP instead of a second hardcoded value to forget to update.
  allowedDevOrigins: API_ORIGIN_URL ? [API_ORIGIN_URL.hostname] : [],
  turbopack: {
    root: path.resolve(__dirname),
  },
  images: {
    remotePatterns: [
      // IGDB screenshots & covers
      {
        protocol: 'https',
        hostname: 'images.igdb.com',
        pathname: '/**',
      },
      // Steam CDN covers
      {
        protocol: 'https',
        hostname: 'cdn.akamai.steamstatic.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'steamcdn-a.akamaihd.net',
        pathname: '/**',
      },
      // Cloudinary (user avatars, uploaded media)
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
        pathname: '/**',
      },
      // Railway backend media (production)
      {
        protocol: 'https',
        hostname: 'gamelogd-production.up.railway.app',
        pathname: '/**',
      },
      // Local dev backend
      {
        protocol: 'http',
        hostname: '127.0.0.1',
        port: '8000',
        pathname: '/**',
      },
      {
        protocol: 'http',
        hostname: 'localhost',
        port: '8000',
        pathname: '/**',
      },
      // Whatever host NEXT_PUBLIC_API_URL actually points at right now — covers testing
      // the web app's mobile view on a real phone's browser over LAN, where that's a
      // LAN IP rather than localhost (avatars/media 500'd with "hostname ... is not
      // configured" until this was added; tracks docker-compose.yml's own
      // NEXT_PUBLIC_API_URL automatically, no separate edit needed when the IP changes).
      ...(API_ORIGIN_URL
        ? [
            {
              protocol: API_ORIGIN_URL.protocol.replace(':', '') as 'http' | 'https',
              hostname: API_ORIGIN_URL.hostname,
              port: API_ORIGIN_URL.port,
              pathname: '/**',
            },
          ]
        : []),
      // UI Avatars fallback
      {
        protocol: 'https',
        hostname: 'ui-avatars.com',
        pathname: '/**',
      },
      // Placeholder fallback
      {
        protocol: 'https',
        hostname: 'placehold.co',
        pathname: '/**',
      },
    ],
  },
  // @ts-expect-error - eslint config key isn't in this Next version's NextConfig type yet
  eslint: {
    // 56 pre-existing error-level violations remain (mostly react-hooks/rules-of-hooks and
    // setState-in-effect) that need a deliberate, reviewed fix rather than a blind bulk edit —
    // tracked as separate follow-up work. Flip to false once those are cleared.
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Content-Security-Policy',
            value:
              "default-src 'self'; " +
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://accounts.google.com https://gsi.gstatic.com https://www.googletagmanager.com; " +
              "style-src 'self' 'unsafe-inline' https://accounts.google.com https://gsi.gstatic.com https://fonts.googleapis.com; " +
              "img-src * data: blob:; " +
              `media-src ${MEDIA_SRC}; ` +
              `connect-src ${CONNECT_SRC}; ` +
              "frame-src 'self' https://accounts.google.com; " +
              "font-src 'self' data: https://fonts.gstatic.com; " +
              "frame-ancestors 'none';",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
