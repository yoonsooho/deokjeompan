'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { BoardKind, ReportKind } from '@cutlog/contracts';
import { api } from '../../lib/api';
import { sessionAuthorization } from '../../lib/session';

export type BoardState = { status: 'idle' | 'success' | 'error'; message: string };

type Result = { ok: true; body: { id?: string } | null } | { ok: false; message: string };

async function send(path: string, method: string, body?: object): Promise<Result> {
  const headers = await sessionAuthorization();
  if (!headers) return { ok: false, message: '로그인이 필요해요.' };
  try {
    const response = await api(path, { method, headers: { ...headers, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const result = response.status === 204 ? null : await response.json().catch(() => null) as { id?: string; message?: string } | null;
    if (response.ok) return { ok: true, body: result };
    if (response.status === 401) return { ok: false, message: '로그인 세션이 만료됐어요. 다시 로그인해 주세요.' };
    return { ok: false, message: response.status < 500 && result?.message ? result.message : '요청에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  } catch {
    return { ok: false, message: '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.' };
  }
}

/** 새 글(id가 null) 또는 수정한 글을 저장하고 그 글로 이동한다. */
export async function savePost(id: string | null, form: FormData): Promise<BoardState> {
  const body = { title: String(form.get('title') ?? ''), body: String(form.get('body') ?? '') };
  const result = id === null
    ? await send('/board/posts', 'POST', body)
    : await send(`/board/posts/${encodeURIComponent(id)}`, 'PUT', body);
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  redirect(`/board/posts/${id ?? result.body?.id ?? ''}`);
}

export async function setLike(kind: BoardKind, id: string, liked: boolean): Promise<BoardState> {
  const result = await send(`/board/${kind}/${encodeURIComponent(id)}/like`, liked ? 'PUT' : 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  return { status: 'success', message: '' };
}

export async function sendReport(kind: ReportKind, id: string, reason: string): Promise<BoardState> {
  const result = await send('/reports', 'POST', { kind, id, reason });
  return result.ok ? { status: 'success', message: '신고했어요. 관리자가 확인할게요.' } : { status: 'error', message: result.message };
}

export async function markNewsSeen() {
  await send('/board/notifications/seen', 'POST');
}

export async function deletePost(id: string): Promise<BoardState> {
  const result = await send(`/board/posts/${encodeURIComponent(id)}`, 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  redirect('/board?type=posts');
}

export async function addComment(kind: BoardKind, id: string, parentId: string | null, form: FormData): Promise<BoardState> {
  const result = await send(`/board/${kind}/${encodeURIComponent(id)}/comments`, 'POST', { body: String(form.get('body') ?? ''), parentId });
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  return { status: 'success', message: '댓글을 남겼어요.' };
}

export async function deleteComment(id: string): Promise<BoardState> {
  const result = await send(`/board/comments/${encodeURIComponent(id)}`, 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  return { status: 'success', message: '' };
}
