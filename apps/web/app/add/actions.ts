'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { api } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { sessionAuthorization } from '../../lib/session';

/** AniList 작품을 덕점판에 추가하고 그 작품으로 이동한다. */
export async function addAnime(form: FormData) {
  const anilistId = Number(form.get('anilistId'));
  const back = `/add?${new URLSearchParams({ q: String(form.get('q') ?? '') })}`;
  const headers = await sessionAuthorization();
  if (!headers) redirect(loginPath(back));

  let slug = '';
  let error = '추가하지 못했어요. 잠시 후 다시 시도해 주세요.';
  try {
    const response = await api('/anime', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ anilistId }), signal: AbortSignal.timeout(15000),
    });
    const body = await response.json().catch(() => null) as { slug?: string; message?: string } | null;
    if (response.ok && body?.slug) slug = body.slug;
    else if (response.status < 500 && body?.message) error = body.message;
  } catch {
    // 아래에서 안내와 함께 돌아간다.
  }
  if (!slug) redirect(`${back}&${new URLSearchParams({ error })}`);
  revalidatePath('/', 'layout');
  redirect(`/anime/${encodeURIComponent(slug)}`);
}
