import type { NextConfig } from 'next';

const api = process.env.API_URL ?? 'http://localhost:4000';

const config: NextConfig = {
  experimental: {
    // The first background removal makes the API fetch its model, which can
    // take minutes; the proxy's 30 second default would cut it off.
    proxyTimeout: 5 * 60 * 1000,
    // A photo and its cut-out travel together, each up to 10 MB.
    proxyClientMaxBodySize: '25mb',
  },
  // The browser only ever talks to this server, so the session cookie is
  // first-party and no CORS setup is needed.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${api}/api/:path*` }];
  },
};

export default config;
