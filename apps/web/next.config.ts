import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  turbopack: { root: resolve(process.cwd(), '../..') },
  devIndicators: false,
  poweredByHeader: false,
  images: {
    // AniList에서 가져온 작품 포스터
    remotePatterns: [new URL('https://s4.anilist.co/file/anilistcdn/**')],
    // 줄인 그림은 서버에 따로 저장된다. 회원이 올린 사진이 거기 남으면 가리거나 지워도 보이므로 우리 포스터만 허락한다.
    localPatterns: [{ pathname: '/art/**', search: '' }],
  },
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
