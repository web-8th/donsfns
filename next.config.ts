import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // The tutorial recorder builds a second copy against the demo DB (tutorial/)
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Expose the Turnstile site key (public by design) to client components
  env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.CLOUDFLARE_SITE_KEY ?? '' },
  serverExternalPackages: ['@react-pdf/renderer'],
};

export default nextConfig;
