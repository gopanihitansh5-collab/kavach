/** @type {import('next').NextConfig} */
const API_ORIGIN = process.env.KAVACH_API_ORIGIN || 'http://127.0.0.1:8000';
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [
      { source: '/api/:path*', destination: API_ORIGIN + '/api/:path*' },
      { source: '/ops', destination: '/' },
    ];
  },
};
export default nextConfig;
