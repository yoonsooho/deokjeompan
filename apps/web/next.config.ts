import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  turbopack: { root: resolve(process.cwd(), '../..') },
  devIndicators: false,
  poweredByHeader: false,
  // AniList에서 가져온 작품 포스터
  images: { remotePatterns: [new URL('https://s4.anilist.co/file/anilistcdn/**')] },
  async headers() {
    return [{
      source: '/:path*',
      headers: [
        // 다른 사이트가 덕점판을 틀 안에 숨겨 띄우고 클릭을 가로채지 못하게 한다.
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
      ],
    }];
  },
};

export default config;
