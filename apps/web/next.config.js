/** @type {import('next').NextConfig} */
const API = process.env.API_INTERNAL_URL || 'http://localhost:4000'

module.exports = {
  reactStrictMode: true,
  transpilePackages: ['@wassel/shared'],
  poweredByHeader: false,
  // Le navigateur parle uniquement à Next (même origine) : cookies de session et CSRF sans configuration CORS.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${API}/api/:path*` }]
  },
}
