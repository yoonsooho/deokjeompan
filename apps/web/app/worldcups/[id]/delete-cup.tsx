'use client';

import { Trash2 } from 'lucide-react';
import { useTransition } from 'react';
import { connectionError } from '../../../lib/connection-error';
import { deleteWorldcup } from '../actions';
import { ask, tell } from '../../../components/confirm';

export function DeleteCup({ id, mine }: { id: string; mine: boolean }) {
  const [pending, startTransition] = useTransition();
  return <button type="button" className="text-button" disabled={pending} onClick={async () => {
    if (!await ask('이 월드컵을 지울까요?', { body: '후보와 사진, 댓글도 함께 지워지고 되돌릴 수 없어요.', ok: '지우기' })) return;
    startTransition(async () => {
      const error = await deleteWorldcup(id, mine).catch(connectionError);
      if (error) void tell(error);
    });
  }}><Trash2 size={15} aria-hidden="true" /> {pending ? '지우는 중…' : '지우기'}</button>;
}
