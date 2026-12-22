import type { MetadataRoute } from 'next';
import { siteUrl } from '../lib/site';

export const dynamic = 'force-dynamic';

/** 검색에 나오면 안 되는 페이지(관리, 내 정보, 로그인, 로그인이 필요한 퀴즈)는 막고 sitemap 위치를 알려준다. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/me', '/login', '/anime/*/quiz', '/board/write', '/board/*/edit'],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
