import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import { setTimeout as wait } from 'node:timers/promises';
import type { AnilistCandidate, AnimeSeason } from '@cutlog/contracts';
import type { AnimeImport } from './catalog.service';
import { findByKoreanTitle, koreanTitles } from './korean-titles';
import { preparedWorks } from './prepared-works';

/** AniList GraphQL API에서 받는 작품 필드 */
export interface AnilistMedia {
  id: number;
  isAdult: boolean;
  title: { romaji: string | null; english: string | null; native: string | null };
  synonyms: string[];
  format: string | null;
  episodes: number | null;
  nextAiringEpisode: { episode: number } | null;
  seasonYear: number | null;
  startDate: { year: number | null };
  genres: string[];
  description: string | null;
  coverImage: { extraLarge: string | null; large: string | null };
}

const mediaFields = `
  id isAdult title { romaji english native } synonyms format episodes nextAiringEpisode { episode }
  seasonYear startDate { year } genres description(asHtml: false) coverImage { extraLarge large }
`;

// AniList 요청 제한(1분에 30번)에 걸리지 않게 여러 번 나눠 부를 때 쉬는 시간
const requestGap = 2_100;

const genreNames: Record<string, string> = {
  Action: '액션', Adventure: '모험', Comedy: '코미디', Drama: '드라마', Ecchi: '에치', Fantasy: '판타지',
  Horror: '호러', 'Mahou Shoujo': '마법소녀', Mecha: '메카', Music: '음악', Mystery: '미스터리',
  Psychological: '심리', Romance: '로맨스', 'Sci-Fi': 'SF', 'Slice of Life': '일상', Sports: '스포츠',
  Supernatural: '초자연', Thriller: '스릴러',
};

const hangul = /\p{Script=Hangul}/u;

function plainText(value: string | null) {
  return (value ?? '')
    .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"').replace(/&#039;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\(Source:[^)]*\)/gi, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000);
}

/** 준비해 둔 한국 제목 → 별칭 중 한글이 들어간 첫 번째 값 → 영어 → 로마자 순서로 고른다. */
export function displayTitle(media: Pick<AnilistMedia, 'id' | 'title' | 'synonyms'>): string {
  return koreanTitles[media.id] ?? media.synonyms.find((name) => hangul.test(name))
    ?? media.title.english ?? media.title.romaji ?? media.title.native ?? `AniList ${media.id}`;
}

/** AniList 응답 → 덕점판 작품 */
export function toAnimeImport(media: AnilistMedia): AnimeImport {
  const { romaji, english, native } = media.title;
  const romajiTitle = romaji ?? english ?? native ?? `AniList ${media.id}`;
  const year = media.seasonYear ?? media.startDate.year;
  if (!year) throw new BadRequestException('방영 연도가 정해지지 않은 작품은 아직 가져올 수 없어요.');
  return {
    anilistId: media.id,
    romajiTitle,
    title: displayTitle(media),
    originalTitle: english ?? romajiTitle,
    aliases: [...new Set([romaji, english, native, ...media.synonyms].filter((name): name is string => Boolean(name)))].slice(0, 20),
    year,
    genres: media.genres.map((genre) => genreNames[genre] ?? genre),
    episodeCount: media.episodes ?? (media.nextAiringEpisode ? media.nextAiringEpisode.episode - 1 : 0),
    cover: media.coverImage.extraLarge ?? media.coverImage.large ?? '',
    description: preparedWorks[media.id]?.description ?? plainText(media.description),
  };
}

/** AniList 검색 결과 → 화면에 보여줄 후보. 이미 있는 작품은 slug를 붙인다. */
export function toCandidates(media: AnilistMedia[], imported: Map<number, string>): AnilistCandidate[] {
  return media.map((item) => ({
    anilistId: item.id,
    title: displayTitle(item),
    originalTitle: item.title.romaji ?? item.title.native ?? '',
    year: item.seasonYear ?? item.startDate.year,
    format: item.format,
    episodeCount: item.episodes ?? (item.nextAiringEpisode ? item.nextAiringEpisode.episode - 1 : 0),
    cover: item.coverImage.large ?? item.coverImage.extraLarge ?? '',
    importedSlug: imported.get(item.id) ?? null,
  }));
}

@Injectable()
export class AnilistClient {
  /** AniList는 한국어 제목을 잘 못 찾으므로, 준비해 둔 한국 제목으로 찾은 작품을 앞에 둔다. */
  async search(query: string): Promise<AnilistMedia[]> {
    const known = findByKoreanTitle(query);
    const data = await this.request<{ known: { media: AnilistMedia[] }; Page: { media: AnilistMedia[] } }>(`
      query ($search: String, $known: [Int]) {
        known: Page(perPage: 10) { media(id_in: $known, type: ANIME, isAdult: false) { ${mediaFields} } }
        Page(perPage: 10) { media(search: $search, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${mediaFields} } }
      }`, { search: query, known });
    const first = known.flatMap((id) => data.known.media.filter((item) => item.id === id));
    return [...first, ...data.Page.media.filter((item) => !known.includes(item.id))];
  }

  /** 인기순 목록 50개. season이 없으면 모든 시기에서 고른다. */
  async browse(page: number, season?: { year: number; season: AnimeSeason }): Promise<{ media: AnilistMedia[]; hasNext: boolean }> {
    const data = await this.request<{ Page: { pageInfo: { hasNextPage: boolean }; media: AnilistMedia[] } }>(`
      query ($page: Int, $season: MediaSeason, $year: Int) {
        Page(page: $page, perPage: 50) {
          pageInfo { hasNextPage }
          media(type: ANIME, isAdult: false, season: $season, seasonYear: $year, format_in: [TV, MOVIE, ONA], sort: POPULARITY_DESC) { ${mediaFields} }
        }
      }`, { page, season: season?.season, year: season?.year });
    return { media: data.Page.media, hasNext: data.Page.pageInfo.hasNextPage };
  }

  async byIds(ids: number[]): Promise<AnilistMedia[]> {
    const result: AnilistMedia[] = [];
    for (let start = 0; start < ids.length; start += 50) {
      if (start > 0) await wait(requestGap);
      const data = await this.request<{ Page: { media: AnilistMedia[] } }>(`
        query ($ids: [Int]) {
          Page(perPage: 50) { media(id_in: $ids, type: ANIME) { ${mediaFields} } }
        }`, { ids: ids.slice(start, start + 50) });
      result.push(...data.Page.media);
    }
    return result;
  }

  private async request<T>(query: string, variables: Record<string, unknown>): Promise<T> {
    let response: Response;
    try {
      response = await fetch(process.env.ANILIST_URL || 'https://graphql.anilist.co', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new BadGatewayException('AniList에 연결할 수 없어요.');
    }
    if (response.status === 429) throw new BadGatewayException('AniList 요청이 너무 많았어요. 1분 뒤에 다시 시도해 주세요.');
    const body = await response.json().catch(() => null) as { data?: T; errors?: unknown[] } | null;
    if (!response.ok || !body?.data) throw new BadGatewayException(`AniList 요청이 실패했어요. (${response.status})`);
    return body.data;
  }
}
