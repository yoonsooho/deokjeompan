'use client';

import { Trash2 } from 'lucide-react';
import { useTransition } from 'react';
import { deleteWorldcup } from '../actions';

export function DeleteCup({ id, mine }: { id: string; mine: boolean }) {
  const [pending, startTransition] = useTransition();
  return <button type="button" className="text-button" disabled={pending} onClick={() => {
    if (!window.confirm('이 월드컵을 지울까요? 후보와 사진도 함께 지워지고 되돌릴 수 없어요.')) return;
    startTransition(async () => {
      const error = await deleteWorldcup(id, mine);
      if (error) window.alert(error);
    });
  }}><Trash2 size={15} aria-hidden="true" /> {pending ? '지우는 중…' : '지우기'}</button>;
}
