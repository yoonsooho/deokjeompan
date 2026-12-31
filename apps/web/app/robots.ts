import type { MetadataRoute } from 'next';
import { siteUrl } from '../lib/site';

export const dynamic = 'force-dynamic';

/** 검색에 나오면 안 되는 페이지(관리, 내 정보, 로그인, 글쓰기)는 막고 sitemap 위치를 알려준다. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin', '/me', '/login', '/add', '/board/write', '/board/*/edit', '/worldcups/new', '/worldcups/*/edit', '/worldcup-photos'],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
