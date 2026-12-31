'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect, RedirectType } from 'next/navigation';
import { randomUUID } from 'node:crypto';
import type { Viewer, WorldcupDraft, WorldcupPicks, WorldcupResults } from '@cutlog/contracts';
import { api } from '../../lib/api';
import { clientAddress } from '../../lib/client-address';
import { guestCookie, guestCookieOptions, isGuestId } from '../../lib/guest-cookie';
import { send } from '../../lib/send';
import { getViewer, getWorldcupResults, sessionAuthorization } from '../../lib/session';

export type SaveResult = { id: string } | { message: string; /** 다시 로그인해야 하면 true */ login: boolean };

/** 새 월드컵(id가 null)이나 고친 월드컵을 저장한다. 화면이 적던 글을 지운 뒤 옮겨 가도록 주소는 옮기지 않는다. */
export async function saveWorldcup(id: string | null, draft: WorldcupDraft): Promise<SaveResult> {
  const result = id === null ? await send('/worldcups', 'POST', draft) : await send(`/worldcups/${encodeURIComponent(id)}`, 'PUT', draft);
  if (!result.ok) return { message: result.message, login: result.status === 401 };
  revalidatePath('/worldcups', 'layout');
  return { id: id ?? result.body?.id ?? '' };
}

/** 지우면 목록으로 가고, 실패하면 화면에 보여줄 안내를 돌려준다. */
export async function deleteWorldcup(id: string, mine: boolean): Promise<string> {
  const result = await send(`/worldcups/${encodeURIComponent(id)}`, 'DELETE');
  if (!result.ok) return result.message;
  revalidatePath('/worldcups', 'layout');
  redirect(mine ? '/worldcups?view=mine' : '/worldcups', RedirectType.replace);
}

export type PickResult = { picks: WorldcupPicks } | { message: string; /** 다시 해 보면 될 수도 있으면 true */ retry: boolean };

/** 내가 뽑은 1등을 저장하고 모두의 1등을 돌려준다. 가입하지 않아도 되고, 다시 하면 마지막 선택으로 바뀐다. */
export async function savePick(id: string, candidateId: string): Promise<PickResult> {
  const failure = { message: '내 선택을 저장하지 못했어요.', retry: true };
  const jar = await cookies();
  const known = jar.get(guestCookie)?.value;
  // 번호는 월드컵 화면을 열 때 proxy.ts가 준다. 그 사이 쿠키를 지운 사람만 여기서 받는다.
  const guest = isGuestId(known) ? known : randomUUID();
  try {
    const response = await api(`/worldcups/${encodeURIComponent(id)}/pick`, {
      method: 'PUT', body: JSON.stringify({ candidateId }),
      headers: { ...await sessionAuthorization(), 'Content-Type': 'application/json', 'X-Guest-Id': guest, 'X-Client-IP': await clientAddress() },
    });
    if (response.ok) {
      if (guest !== known) jar.set(guestCookie, guest, guestCookieOptions());
      return { picks: await response.json() as WorldcupPicks };
    }
    if (response.status === 429) return { message: '지금은 저장이 많이 몰렸어요. 10분쯤 뒤에 다시 해 보세요.', retry: true };
    if (![403, 404, 409].includes(response.status)) return failure;
    const { message } = await response.json() as { message: string };
    return { message, retry: false };
  } catch {
    return failure;
  }
}

export type Talk = Pick<WorldcupResults, 'comments' | 'canComment'> & { count: number; viewer: Viewer | null };

/** 1등이 나온 화면에서 보여줄 댓글 */
export async function loadTalk(id: string): Promise<Talk | { message: string }> {
  try {
    const [results, viewer] = await Promise.all([getWorldcupResults(id), getViewer()]);
    if (!results || results === 'hidden') return { message: '그 사이 지워졌거나 가려진 월드컵이에요.' };
    return { comments: results.comments, canComment: results.canComment, count: results.commentCount, viewer };
  } catch {
    return { message: '댓글을 불러오지 못했어요.' };
  }
}
