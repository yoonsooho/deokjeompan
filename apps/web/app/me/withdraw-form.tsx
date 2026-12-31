'use client';

import { useState, useTransition } from 'react';
import { withdraw } from '../login/actions';
import { ask } from '../../components/confirm';

export function WithdrawForm() {
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  return <details className="password-box">
    <summary>회원 탈퇴</summary>
    <p>계정과 뱃지, 내가 쓴 리뷰·글·댓글, 내가 만든 월드컵과 티어표, 사진이 모두 지워지고 되돌릴 수 없어요.</p>
    <form onSubmit={async (event) => {
      event.preventDefault();
      const password = String(new FormData(event.currentTarget).get('password'));
      if (!await ask('정말 탈퇴할까요?', { body: '지운 내용은 되돌릴 수 없어요.', ok: '탈퇴하기' })) return;
      startTransition(async () => setMessage(await withdraw(password) ?? ''));
    }}>
      <fieldset disabled={pending}>
        <label className="field">비밀번호 확인<input type="password" name="password" autoComplete="current-password" required maxLength={128} /></label>
        <button className="button button-ghost" type="submit">{pending ? '탈퇴하는 중…' : '탈퇴하기'}</button>
      </fieldset>
      <p className="form-status error" role="status">{message}</p>
    </form>
  </details>;
}
