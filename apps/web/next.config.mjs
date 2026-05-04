/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@paymentsx/shared'],
  experimental: {
    typedRoutes: false,
  },
};

export default nextConfig;
