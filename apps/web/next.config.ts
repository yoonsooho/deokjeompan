import type { NextConfig } from 'next';
import { resolve } from 'node:path';

const config: NextConfig = {
  turbopack: { root: resolve(process.cwd(), '../..') },
  devIndicators: false,
  poweredByHeader: false,
  // AniList에서 가져온 작품 포스터
  images: { remotePatterns: [new URL('https://s4.anilist.co/file/anilistcdn/**')] },
};

export default config;
