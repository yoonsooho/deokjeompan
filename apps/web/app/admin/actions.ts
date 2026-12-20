'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { CatalogRefreshResult } from '@cutlog/contracts';
import { api } from '../../lib/api';
import { sessionAuthorization } from '../../lib/session';

function adminPath(params: Record<string, string>) {
  return `/admin?${new URLSearchParams(params)}`;
}

/** AniList 작품 하나를 덕점판에 추가하고, 추가된 작품 페이지로 이동한다. */
export async function importAnime(form: FormData) {
  const anilistId = Number(form.get('anilistId'));
  const q = String(form.get('q') ?? '');
  const headers = await sessionAuthorization();
  if (!headers || !Number.isSafeInteger(anilistId)) redirect(adminPath({ q, error: '요청을 확인해 주세요.' }));

  let slug: string | null = null;
  let error = '가져오기에 실패했어요. 잠시 후 다시 시도해 주세요.';
  try {
    const response = await api('/admin/anime', {
      method: 'POST',
      headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ anilistId }),
      signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => null) as { slug?: string; message?: string } | null;
    if (response.ok && body?.slug) slug = body.slug;
    else if (body?.message) error = body.message;
  } catch {
    // 아래에서 오류 메시지와 함께 돌아간다.
  }
  if (!slug) redirect(adminPath({ q, error }));
  revalidatePath('/');
  redirect(`/anime/${encodeURIComponent(slug)}`);
}

/** 가져온 작품들의 화수·포스터를 AniList 최신값으로 갱신한다. */
export async function refreshCatalog() {
  const headers = await sessionAuthorization();
  if (!headers) redirect('/admin');
  let result: CatalogRefreshResult | null = null;
  try {
    const response = await api('/admin/anime/refresh', { method: 'POST', headers, signal: AbortSignal.timeout(30000) });
    if (response.ok) result = await response.json() as CatalogRefreshResult;
  } catch {
    // 아래에서 오류 메시지와 함께 돌아간다.
  }
  if (!result) redirect(adminPath({ error: '새로고침에 실패했어요. 잠시 후 다시 시도해 주세요.' }));
  revalidatePath('/');
  redirect(adminPath({ refreshed: String(result.updated) }));
}
