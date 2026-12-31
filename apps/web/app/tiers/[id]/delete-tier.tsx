'use client';

import { Trash2 } from 'lucide-react';
import { useTransition } from 'react';
import { ask, tell } from '../../../components/confirm';
import { connectionError } from '../../../lib/connection-error';
import { deleteTier } from '../actions';

export function DeleteTier({ id, mine }: { id: string; mine: boolean }) {
  const [pending, startTransition] = useTransition();
  return <button type="button" className="text-button" disabled={pending} onClick={async () => {
    if (!await ask('이 티어표를 지울까요?', { body: '사진도 함께 지워지고 되돌릴 수 없어요. 보낸 링크도 열리지 않아요.', ok: '지우기' })) return;
    startTransition(async () => {
      const error = await deleteTier(id, mine).catch(connectionError);
      if (error) void tell(error);
    });
  }}><Trash2 size={15} aria-hidden="true" /> {pending ? '지우는 중…' : '지우기'}</button>;
}
