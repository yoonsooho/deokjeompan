import { cache } from 'react';
import type { AnimeCard, AnimeDetail, AnimeEpisodes, AnimeQuiz, BoardDetail, BoardPage, Profile, EpisodeDetail, LatestReview, MyReview, SignupOptions, TierPage, TierSummary, WorldcupPage, WorldcupSummary } from '@cutlog/contracts';

const apiUrl = (process.env.API_URL || 'http://127.0.0.1:4000/api').replace(/\/$/, '');

export function api(path: string, options?: RequestInit) {
  return fetch(`${apiUrl}${path}`, { ...options, cache: 'no-store', signal: options?.signal ?? AbortSignal.timeout(5000) });
}

async function get<T>(path: string): Promise<T | null> {
  const response = await api(path);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Cutlog API returned ${response.status}`);
  return response.json() as Promise<T>;
}

export function getAnimeList(filters: { q: string; genre: string; sort: string }) {
  return get<AnimeCard[]>(`/anime?${new URLSearchParams(filters)}`);
}

export const getAnime = cache((slug: string) => get<AnimeDetail>(`/anime/${encodeURIComponent(slug)}`));
export const getEpisode = cache((slug: string, episode: string) =>
  get<EpisodeDetail>(`/anime/${encodeURIComponent(slug)}/episodes/${encodeURIComponent(episode)}`),
);
export const getAllEpisodes = () => get<AnimeEpisodes[]>('/episodes');
export const getBoard = (filters: Record<string, string>) => get<BoardPage>(`/board?${new URLSearchParams(filters)}`);
export const getProfile = (nickname: string, page: string) => get<Profile>(`/profiles/${encodeURIComponent(nickname)}?${new URLSearchParams({ page })}`);
export const getWorldcups = (page: string) => get<WorldcupPage>(`/worldcups?${new URLSearchParams({ page })}`);
export const getOfficialCups = () => get<WorldcupSummary[]>('/worldcups/official');
export const getOfficialTiers = () => get<TierSummary[]>('/tiers/official');
export const getTiers = (page: string) => get<TierPage>(`/tiers?${new URLSearchParams({ page })}`);
export const getSignupOptions = () => get<SignupOptions>('/auth/signup');
export const getRecentReviews = () => get<LatestReview[]>('/reviews/recent');

export async function getAnimeQuiz(slug: string, headers: { Authorization: string } | null) {
  const response = await api(`/anime/${encodeURIComponent(slug)}/quiz`, headers ? { headers } : undefined);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Unable to load quiz (${response.status})`);
  return response.json() as Promise<AnimeQuiz>;
}

/** 로그인한 회원이 이 작품(episode가 null) 또는 회차에 남긴 리뷰 */
export async function getMyReview(slug: string, episode: number | null, headers: { Authorization: string }) {
  const target = `/anime/${encodeURIComponent(slug)}${episode === null ? '' : `/episodes/${episode}`}`;
  const response = await api(`${target}/reviews/mine`, { headers });
  if (response.status === 401 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Unable to load my review (${response.status})`);
  return (await response.json() as MyReview).review;
}
