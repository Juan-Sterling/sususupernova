import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Pure API backend deployed to Vercel; keep bundle lean.
  poweredByHeader: false,
};

export default nextConfig;
