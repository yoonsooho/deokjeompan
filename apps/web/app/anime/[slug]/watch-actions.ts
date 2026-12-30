'use server';

import { revalidatePath } from 'next/cache';
import type { WatchStatus } from '@cutlog/contracts';
import { api } from '../../../lib/api';
import { sessionAuthorization } from '../../../lib/session';

/** status가 null이면 내 목록에서 뺀다. 실패하면 화면에 보여줄 안내를 돌려준다. */
export async function setWatchStatus(slug: string, status: WatchStatus | null): Promise<string> {
  const headers = await sessionAuthorization();
  if (!headers) return '다시 로그인해 주세요.';
  try {
    const response = await api(`/watchlist/${encodeURIComponent(slug)}`, status
      ? { method: 'PUT', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) }
      : { method: 'DELETE', headers });
    if (response.status === 401) return '다시 로그인해 주세요.';
    if (!response.ok) return '저장하지 못했어요. 잠시 후 다시 시도해 주세요.';
  } catch {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  revalidatePath(`/anime/${slug}`);
  revalidatePath('/me');
  return '';
}
