'use server';

import { revalidatePath } from 'next/cache';
import { redirect, RedirectType } from 'next/navigation';
import type { TierDraft } from '@cutlog/contracts';
import { send } from '../../lib/send';

export type SaveResult = { id: string } | { message: string; /** 다시 로그인해야 하면 true */ login: boolean };

/** 새 티어표(id가 null)나 고친 티어표를 저장한다. 화면이 적던 글을 지운 뒤 옮겨 가도록 주소는 옮기지 않는다. */
export async function saveTier(id: string | null, draft: TierDraft): Promise<SaveResult> {
  const result = id === null ? await send('/tiers', 'POST', draft) : await send(`/tiers/${encodeURIComponent(id)}`, 'PUT', draft);
  if (!result.ok) return { message: result.message, login: result.status === 401 };
  revalidatePath('/tiers', 'layout');
  return { id: id ?? result.body?.id ?? '' };
}

/** 지우면 목록으로 가고, 실패하면 화면에 보여줄 안내를 돌려준다. */
export async function deleteTier(id: string, mine: boolean): Promise<string> {
  const result = await send(`/tiers/${encodeURIComponent(id)}`, 'DELETE');
  if (!result.ok) return result.message;
  revalidatePath('/tiers', 'layout');
  redirect(mine ? '/tiers?view=mine' : '/tiers', RedirectType.replace);
}
