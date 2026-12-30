'use client';

import { useState, useTransition } from 'react';
import { changeNickname } from '../login/actions';

export function NicknameForm({ nickname }: { nickname: string }) {
  const [state, setState] = useState<{ status: 'success' | 'error'; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return <details className="password-box">
    <summary>닉네임 바꾸기</summary>
    <form onSubmit={(event) => {
      event.preventDefault();
      const next = String(new FormData(event.currentTarget).get('nickname'));
      startTransition(async () => {
        const message = await changeNickname(next);
        setState(message ? { status: 'error', message } : { status: 'success', message: '닉네임을 바꿨어요. 전에 쓴 글에도 새 닉네임이 보여요.' });
      });
    }}>
      <fieldset disabled={pending}>
        <label className="field">새 닉네임 (2~20자, 하루에 3번까지)<input name="nickname" autoComplete="nickname" defaultValue={nickname} required minLength={2} maxLength={20} /></label>
        <button className="button button-primary" type="submit">{pending ? '바꾸는 중…' : '닉네임 바꾸기'}</button>
      </fieldset>
      <p className={`form-status ${state?.status ?? ''}`} role="status">{state?.message}</p>
    </form>
  </details>;
}
