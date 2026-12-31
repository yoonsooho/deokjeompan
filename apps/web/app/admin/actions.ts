'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { BulkImportResult, CatalogRefreshResult, QuizDraftQuestion, ReportKind } from '@cutlog/contracts';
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
    const response = await api('/admin/anime/refresh', { method: 'POST', headers, signal: AbortSignal.timeout(120000) });
    if (response.ok) result = await response.json() as CatalogRefreshResult;
  } catch {
    // 아래에서 오류 메시지와 함께 돌아간다.
  }
  if (!result) redirect(adminPath({ view: 'list', error: '새로고침에 실패했어요. 잠시 후 다시 시도해 주세요.' }));
  revalidatePath('/');
  redirect(adminPath({ view: 'list', refreshed: String(result.updated) }));
}

async function send(path: string, method: string, body?: object): Promise<{ ok: boolean; message: string; body: unknown }> {
  const headers = await sessionAuthorization();
  if (!headers) return { ok: false, message: '로그인이 필요해요.', body: null };
  try {
    const response = await api(path, {
      method, headers: { ...headers, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    const result = response.status === 204 ? null : await response.json().catch(() => null) as { message?: string } | null;
    return { ok: response.ok, message: response.ok ? '' : result?.message ?? '요청에 실패했어요.', body: result };
  } catch {
    return { ok: false, message: '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.', body: null };
  }
}

export type AdminState = { status: 'success' | 'error'; message: string };

/** 고른 작품들을 한꺼번에 추가한다. */
export async function importMany(anilistIds: number[]): Promise<AdminState> {
  const result = await send('/admin/anime/bulk', 'POST', { anilistIds });
  if (!result.ok) return { status: 'error', message: result.message };
  const { added, existing, skipped } = result.body as BulkImportResult;
  revalidatePath('/', 'layout');
  return { status: 'success', message: [`${added}개를 추가했어요.`, existing && `${existing}개는 이미 있어요.`, skipped && `${skipped}개는 정보가 부족해서 건너뛰었어요.`].filter(Boolean).join(' ') };
}

export async function renameAnime(slug: string, title: string): Promise<AdminState> {
  const result = await send(`/admin/anime/${encodeURIComponent(slug)}`, 'PUT', { title });
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/', 'layout');
  return { status: 'success', message: '저장했어요.' };
}

export async function removeAnime(slug: string): Promise<AdminState> {
  const result = await send(`/admin/anime/${encodeURIComponent(slug)}`, 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/', 'layout');
  return { status: 'success', message: '지웠어요.' };
}

export async function saveQuiz(slug: string, questions: QuizDraftQuestion[]): Promise<AdminState> {
  const result = await send(`/admin/anime/${encodeURIComponent(slug)}/quiz`, 'PUT', { questions });
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/', 'layout');
  return { status: 'success', message: '퀴즈를 저장했어요. 이제 이 작품은 퀴즈를 풀어야 새 리뷰를 쓸 수 있어요.' };
}

export async function removeQuiz(slug: string): Promise<AdminState> {
  const result = await send(`/admin/anime/${encodeURIComponent(slug)}/quiz`, 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/', 'layout');
  return { status: 'success', message: '퀴즈를 없앴어요. 이제 로그인만 하면 리뷰를 쓸 수 있어요.' };
}

/** 회원이 만든 월드컵이나 티어표를 가리거나 다시 보이게 한다. 다시 보이게 하면 신고도 닫힌다. */
export async function hideReported(kind: 'worldcups' | 'tiers', id: string, hidden: boolean): Promise<string> {
  const result = await send(`/admin/${kind}/${encodeURIComponent(id)}/hidden`, 'PUT', { hidden });
  if (!result.ok) return result.message;
  revalidatePath('/', 'layout');
  return '';
}

/** 신고를 닫는다. remove면 신고된 내용도 지운다. 실패하면 안내를 돌려준다. */
export async function closeReport(kind: ReportKind, id: string, remove: boolean): Promise<string> {
  const result = await send(`/admin/reports/${kind}/${encodeURIComponent(id)}${remove ? '/content' : ''}`, 'DELETE');
  if (!result.ok) return result.message;
  revalidatePath('/', 'layout');
  return '';
}
