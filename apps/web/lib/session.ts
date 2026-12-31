import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Notification, Ranking, Viewer, BoardDetail, BoardPage, EarnedBadge, ReviewLikers, WatchEntry } from '@cutlog/contracts';
import { api } from './api';

export const sessionCookie = 'cutlog_session';

export async function sessionAuthorization() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

export const getViewer = cache(async (): Promise<Viewer | null> => {
  const headers = await sessionAuthorization();
  if (!headers) return null;
  const response = await api('/auth/me', { headers });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Unable to load account (${response.status})`);
  return response.json() as Promise<Viewer>;
});

export const getMyBadges = cache(async (): Promise<EarnedBadge[]> => {
  const headers = await sessionAuthorization();
  if (!headers) return [];
  const response = await api('/auth/badges', { headers });
  if (response.status === 401) return [];
  if (!response.ok) throw new Error(`Unable to load badges (${response.status})`);
  return response.json() as Promise<EarnedBadge[]>;
});

/** 덕력 순위. 로그인했으면 내 순위도 함께 온다. */
export async function getRanking(): Promise<Ranking> {
  const headers = await sessionAuthorization();
  const response = await api('/ranking', headers ? { headers } : undefined);
  if (!response.ok) throw new Error(`Unable to load ranking (${response.status})`);
  return response.json() as Promise<Ranking>;
}

export async function getNotifications(): Promise<Notification[]> {
  const headers = await sessionAuthorization();
  const response = headers && await api('/board/notifications', { headers });
  if (!response || response.status === 401) return [];
  if (!response.ok) throw new Error(`Unable to load notifications (${response.status})`);
  return response.json() as Promise<Notification[]>;
}

/** 내 애니 목록. 로그인하지 않았으면 빈 목록 */
export async function getWatchlist(): Promise<WatchEntry[]> {
  const headers = await sessionAuthorization();
  const response = headers && await api('/watchlist', { headers });
  if (!response || response.status === 401) return [];
  if (!response.ok) throw new Error(`Unable to load watchlist (${response.status})`);
  return response.json() as Promise<WatchEntry[]>;
}

export async function getMyBoard(type: string, page: string): Promise<BoardPage | null> {
  const headers = await sessionAuthorization();
  if (!headers) return null;
  const response = await api(`/board/mine?${new URLSearchParams({ type, page })}`, { headers });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Unable to load my posts (${response.status})`);
  return response.json() as Promise<BoardPage>;
}

/** 게시판 글 하나와 댓글. 로그인했으면 수정·삭제할 수 있는지도 함께 온다. */
export const getBoardItem = cache(async (kind: string, id: string): Promise<BoardDetail | null> => {
  const headers = await sessionAuthorization();
  const response = await api(`/board/${encodeURIComponent(kind)}/${encodeURIComponent(id)}`, headers ? { headers } : undefined);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Unable to load board item (${response.status})`);
  return response.json() as Promise<BoardDetail>;
});

/** 리뷰에 좋아요를 누른 회원. 로그인하지 않았거나 그 사이 리뷰가 지워졌으면 null */
export async function getReviewLikers(id: string): Promise<ReviewLikers | null> {
  const headers = await sessionAuthorization();
  const response = headers && await api(`/board/reviews/${encodeURIComponent(id)}/likes`, { headers });
  if (!response || response.status === 401 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Unable to load likers (${response.status})`);
  return response.json() as Promise<ReviewLikers>;
}
