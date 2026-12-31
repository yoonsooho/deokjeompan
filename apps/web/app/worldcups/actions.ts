'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { WorldcupDraft } from '@cutlog/contracts';
import { send } from '../../lib/send';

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
  redirect(mine ? '/worldcups?view=mine' : '/worldcups');
}
