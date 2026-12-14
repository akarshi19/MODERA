import type { NextConfig } from 'next';

const api = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  // The browser only ever talks to this server, so the session cookie is
  // first-party and no CORS setup is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};

export default config;
