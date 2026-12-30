'use client';

import { useState, useTransition } from 'react';
import { changePassword } from '../login/actions';

export function PasswordForm() {
  const [state, setState] = useState<{ status: 'success' | 'error'; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  return <details className="password-box">
    <summary>비밀번호 바꾸기</summary>
    <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      const next = String(data.get('next'));
      if (next !== data.get('again')) return setState({ status: 'error', message: '새 비밀번호 두 칸이 서로 달라요.' });
      startTransition(async () => {
        const message = await changePassword(String(data.get('current')), next);
        if (message) return setState({ status: 'error', message });
        form.reset();
        setState({ status: 'success', message: '비밀번호를 바꿨어요. 다른 기기는 모두 로그아웃됐어요.' });
      });
    }}>
      <fieldset disabled={pending}>
        <label className="field">지금 비밀번호<input type="password" name="current" autoComplete="current-password" required maxLength={128} /></label>
        <label className="field">새 비밀번호 (9자 이상)<input type="password" name="next" autoComplete="new-password" required minLength={9} maxLength={128} /></label>
        <label className="field">새 비밀번호 한 번 더<input type="password" name="again" autoComplete="new-password" required minLength={9} maxLength={128} /></label>
        <button className="button button-primary" type="submit">{pending ? '바꾸는 중…' : '비밀번호 바꾸기'}</button>
      </fieldset>
      <p className={`form-status ${state?.status ?? ''}`} role="status">{state?.message}</p>
    </form>
  </details>;
}
