'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import type { BoardKind, CommentKind, ReportKind } from '@cutlog/contracts';
import { send } from '../../lib/send';

export type BoardState = { status: 'idle' | 'success' | 'error'; message: string };

/** 새 글(id가 null) 또는 수정한 글을 저장하고 그 글로 이동한다. */
export async function savePost(id: string | null, form: FormData): Promise<BoardState> {
  const body = { title: String(form.get('title') ?? ''), body: String(form.get('body') ?? '') };
  const result = id === null
    ? await send('/board/posts', 'POST', body)
    : await send(`/board/posts/${encodeURIComponent(id)}`, 'PUT', body);
  if (!result.ok) return { status: 'error', message: result.message };
  revalidatePath('/board', 'layout');
  redirect(`/board/posts/${id ?? result.body?.id ?? ''}`, RedirectType.replace);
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
  redirect('/board?type=posts', RedirectType.replace);
}

/** 댓글이 보이는 화면을 새로 그린다. */
function refreshDiscussions() {
  revalidatePath('/board', 'layout');
  revalidatePath('/worldcups', 'layout');
  revalidatePath('/quiz/worldcup', 'layout');
}

export async function addComment(kind: CommentKind, id: string, parentId: string | null, form: FormData): Promise<BoardState> {
  const result = await send(`/board/${kind}/${encodeURIComponent(id)}/comments`, 'POST', { body: String(form.get('body') ?? ''), parentId });
  if (!result.ok) return { status: 'error', message: result.message };
  refreshDiscussions();
  return { status: 'success', message: '댓글을 남겼어요.' };
}

export async function deleteComment(id: string): Promise<BoardState> {
  const result = await send(`/board/comments/${encodeURIComponent(id)}`, 'DELETE');
  if (!result.ok) return { status: 'error', message: result.message };
  refreshDiscussions();
  return { status: 'success', message: '' };
}
