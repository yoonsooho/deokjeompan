import type { Metadata } from 'next';

/**
 * 사이트의 공개 주소. sitemap, robots, canonical처럼 전체 주소(https://...)가 필요한 곳에서 쓴다.
 * 서버에서는 compose.yaml의 SITE_URL(예: https://54-181-0-164.sslip.io)이 들어온다.
 */
export function siteUrl() {
  return (process.env.SITE_URL || 'http://127.0.0.1:3100').replace(/\/$/, '');
}

/** 카카오톡·X 등에 링크를 보냈을 때 뜨는 미리보기. 그림을 주지 않으면 덕점판 기본 그림을 쓴다. */
export function shareCard(title: string, description: string, cover?: string): Pick<Metadata, 'openGraph' | 'twitter'> {
  const images = cover ? [{ url: cover, alt: '' }] : [{ url: '/og.png', width: 1200, height: 630, alt: '덕점판' }];
  return {
    openGraph: { type: 'website', siteName: '덕점판', locale: 'ko_KR', title, description, images },
    // 포스터는 세로로 길어서 작은 카드로, 기본 그림은 큰 카드로 보여준다.
    twitter: { card: cover ? 'summary' : 'summary_large_image', title, description, images },
  };
}

/** 검색 결과와 미리보기에 맞게 줄거리를 줄인다. */
export function shorten(text: string, max = 150) {
  const line = text.replace(/\s+/g, ' ').trim();
  return line.length > max ? `${line.slice(0, max - 1).trimEnd()}…` : line;
}
