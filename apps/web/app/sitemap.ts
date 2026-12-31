import type { MetadataRoute } from 'next';
import { getAnimeList, getOfficialCups, getOfficialTiers } from '../lib/api';
import { siteUrl } from '../lib/site';

// 작품은 관리자가 계속 추가하고, 사이트 주소도 서버 환경변수로 정해지니 요청할 때마다 만든다.
export const dynamic = 'force-dynamic';

/** 검색 로봇에게 알려줄 페이지 목록: 홈, 전체 회차, 게시판, 월드컵, 티어표, 퀴즈 목록, 작품 페이지, 회차 페이지 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const pages: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${base}/episodes`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/board`, changeFrequency: 'daily', priority: 0.7 },
    { url: `${base}/quiz/ranking`, changeFrequency: 'daily', priority: 0.5 },
    { url: `${base}/worldcups`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${base}/quiz/worldcup`, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${base}/tiers`, changeFrequency: 'daily', priority: 0.6 },
    { url: `${base}/tiers/strongest`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${base}/quiz`, changeFrequency: 'weekly', priority: 0.6 },
  ];
  for (const { id } of await getOfficialCups().catch(() => null) ?? []) pages.push({ url: `${base}/worldcups/${id}`, changeFrequency: 'monthly', priority: 0.5 });
  for (const { id } of await getOfficialTiers().catch(() => null) ?? []) pages.push({ url: `${base}/tiers/${id}`, changeFrequency: 'monthly', priority: 0.5 });
  const works = await getAnimeList({ q: '', genre: '', sort: '' }).catch(() => null);
  for (const anime of works ?? []) {
    pages.push({ url: `${base}/anime/${anime.slug}`, changeFrequency: 'daily', priority: 0.8 });
    if (anime.hasQuiz) pages.push({ url: `${base}/anime/${anime.slug}/quiz`, changeFrequency: 'monthly', priority: 0.7 });
    for (let episode = 1; episode <= anime.episodeCount; episode++) {
      pages.push({ url: `${base}/anime/${anime.slug}/episodes/${episode}`, changeFrequency: 'weekly', priority: 0.5 });
    }
  }
  return pages;
}
