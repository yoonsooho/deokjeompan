'use client';

import { useActionState, useRef, useState, useTransition } from 'react';
import { authenticate, sendEmailCode } from './actions';

export function AuthForm({ register, emailRequired, next }: { register: boolean; emailRequired: boolean; next: string }) {
  const [message, action, pending] = useActionState(authenticate.bind(null, register ? 'register' : 'login', next), '');
  const [username, setUsername] = useState('');
  const [nickname, setNickname] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  /** 번호를 보낸 주소. 보낸 뒤에 주소를 고치면 다시 받아야 한다. */
  const [sentTo, setSentTo] = useState('');
  const [mailError, setMailError] = useState('');
  const [sending, startSending] = useTransition();
  const emailInput = useRef<HTMLInputElement>(null);

  function sendCode() {
    if (!emailInput.current?.reportValidity()) return;
    startSending(async () => {
      const error = await sendEmailCode(email);
      setMailError(error);
      if (error) return;
      setSentTo(email);
      setCode('');
    });
  }

  return <form className="account-form" action={action}>
    <fieldset disabled={pending}>
      <label className="field">아이디
        <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
          minLength={3} maxLength={24} pattern="[A-Za-z0-9_]{3,24}" required
          value={username} onChange={(event) => setUsername(event.target.value)} />
      </label>
      {register && <label className="field">닉네임
        <input name="nickname" autoComplete="nickname" minLength={2} maxLength={20} required
          value={nickname} onChange={(event) => setNickname(event.target.value)} />
      </label>}
      <label className="field">비밀번호
        <input type="password" name="password" autoComplete={register ? 'new-password' : 'current-password'}
          minLength={register ? 9 : undefined} maxLength={128} required />
      </label>
      {register && <p className="form-help">아이디는 영문, 숫자, 밑줄로 3~24자, 비밀번호는 9자 이상으로 입력해 주세요.</p>}
      {emailRequired && <div className="email-check">
        <label className="field">이메일
          <input ref={emailInput} type="email" name="email" autoComplete="email" maxLength={254} required
            value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <button className="button button-ghost" type="button" onClick={sendCode} disabled={sending}>
          {sending ? '보내는 중…' : sentTo ? '인증번호 다시 받기' : '인증번호 받기'}
        </button>
        <p className="form-status error" role="alert">{mailError}</p>
        {sentTo !== '' && sentTo === email && <>
          <p className="form-help" role="status">{sentTo} 주소로 6자리 숫자를 보냈어요. 10분 안에 적어 주세요. 안 보이면 스팸함도 확인해 보세요.</p>
          <label className="field">인증번호
            <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="메일로 받은 6자리 숫자" required
              value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} />
          </label>
        </>}
      </div>}
      <button className="button button-primary save-button" type="submit" disabled={pending || (emailRequired && (!sentTo || sentTo !== email))}>
        {pending ? '처리 중…' : register ? '회원가입' : '로그인'}
      </button>
    </fieldset>
    <p className="form-status error" role="status">{message}</p>
  </form>;
}
