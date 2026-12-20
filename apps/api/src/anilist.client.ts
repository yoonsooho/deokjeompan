import { BadGatewayException, BadRequestException, Injectable } from '@nestjs/common';
import type { AnimeImport } from './catalog.service';

/** AniList GraphQL API에서 받는 작품 필드 */
export interface AnilistMedia {
  id: number;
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
  id title { romaji english native } synonyms format episodes nextAiringEpisode { episode }
  seasonYear startDate { year } genres description(asHtml: false) coverImage { extraLarge large }
`;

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

/** AniList 응답 → 덕점판 작품. 한국어 제목은 별칭 중 한글이 들어간 첫 번째 값을 쓴다. */
export function toAnimeImport(media: AnilistMedia): AnimeImport {
  const { romaji, english, native } = media.title;
  const romajiTitle = romaji ?? english ?? native ?? `AniList ${media.id}`;
  const korean = media.synonyms.find((name) => hangul.test(name));
  const year = media.seasonYear ?? media.startDate.year;
  if (!year) throw new BadRequestException('방영 연도가 정해지지 않은 작품은 아직 가져올 수 없어요.');
  return {
    anilistId: media.id,
    romajiTitle,
    title: korean ?? english ?? romajiTitle,
    originalTitle: english ?? romajiTitle,
    aliases: [...new Set([romaji, english, native, ...media.synonyms].filter((name): name is string => Boolean(name)))].slice(0, 20),
    year,
    genres: media.genres.map((genre) => genreNames[genre] ?? genre),
    episodeCount: media.episodes ?? (media.nextAiringEpisode ? media.nextAiringEpisode.episode - 1 : 0),
    cover: media.coverImage.extraLarge ?? media.coverImage.large ?? '',
    description: plainText(media.description),
  };
}

@Injectable()
export class AnilistClient {
  async search(query: string): Promise<AnilistMedia[]> {
    const data = await this.request<{ Page: { media: AnilistMedia[] } }>(`
      query ($search: String) {
        Page(perPage: 10) { media(search: $search, type: ANIME, isAdult: false, sort: SEARCH_MATCH) { ${mediaFields} } }
      }`, { search: query });
    return data.Page.media;
  }

  async byIds(ids: number[]): Promise<AnilistMedia[]> {
    const result: AnilistMedia[] = [];
    for (let start = 0; start < ids.length; start += 50) {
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
    const body = await response.json().catch(() => null) as { data?: T; errors?: unknown[] } | null;
    if (!response.ok || !body?.data) throw new BadGatewayException(`AniList 요청이 실패했어요. (${response.status})`);
    return body.data;
  }
}
