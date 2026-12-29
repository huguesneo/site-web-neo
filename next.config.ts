import type { NextConfig } from 'next';
import path from 'path';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  images: {
    formats: ['image/webp', 'image/avif'],
    // Seuls hôtes servant des images à next/image : le CDN Sanity (héro d'article),
    // WordPress/WooCommerce et NEO Hub (images produits). Le logo est local. On évite le
    // joker `**` (n'importe quel domaine devient un proxy d'optimisation ouvert).
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
        pathname: '/images/**',
      },
      {
        protocol: 'https',
        hostname: 'wp.neoperformance.ca',
        pathname: '/wp-content/**',
      },
      {
        // Photos de la boutique ajoutées dans NEO Hub
        protocol: 'https',
        hostname: 'cbqwrmyctsfdqmenczhm.supabase.co',
        pathname: '/storage/v1/object/public/boutique-photos/**',
      },
    ],
  },
  compress: true,
  poweredByHeader: false,
  // On laisse le middleware gérer lui-même le slash final pour éviter une
  // chaîne de redirections (308 de normalisation + 301 de migration) sur les
  // anciennes URLs WordPress, qui avaient toutes un slash final.
  skipTrailingSlashRedirect: true,
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
        ],
      },
      {
        // Le lien personnel porte un jeton dans son adresse : il ne part nulle part.
        source: '/abonnement/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
      {
        // Même chose pour le suivi d'un colis.
        source: '/suivi/:path*',
        headers: [{ key: 'Referrer-Policy', value: 'no-referrer' }],
      },
    ];
  },
};

export default nextConfig;
