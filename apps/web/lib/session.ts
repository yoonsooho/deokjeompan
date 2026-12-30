import { cookies } from 'next/headers';
import { cache } from 'react';
import type { Account, BoardDetail, BoardPage, EarnedBadge } from '@cutlog/contracts';
import { api } from './api';

export const sessionCookie = 'cutlog_session';

export async function sessionAuthorization() {
  const token = (await cookies()).get(sessionCookie)?.value;
  return token ? { Authorization: `Bearer ${token}` } : null;
}

export const getViewer = cache(async (): Promise<Account | null> => {
  const headers = await sessionAuthorization();
  if (!headers) return null;
  const response = await api('/auth/me', { headers });
  if (response.status === 401) return null;
  if (!response.ok) throw new Error(`Unable to load account (${response.status})`);
  return response.json() as Promise<Account>;
});

export const getMyBadges = cache(async (): Promise<EarnedBadge[]> => {
  const headers = await sessionAuthorization();
  if (!headers) return [];
  const response = await api('/auth/badges', { headers });
  if (response.status === 401) return [];
  if (!response.ok) throw new Error(`Unable to load badges (${response.status})`);
  return response.json() as Promise<EarnedBadge[]>;
});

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
