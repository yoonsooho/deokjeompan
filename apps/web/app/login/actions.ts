'use server';

import { revalidatePath } from 'next/cache';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import type { AccountSession } from '@cutlog/contracts';
import { api } from '../../lib/api';
import { internalPath } from '../../lib/return-path';
import { sessionAuthorization, sessionCookie } from '../../lib/session';

/** 앞단의 Caddy가 적어 준 접속 주소. API가 무차별 시도와 메일 도배를 막을 때 쓴다. */
async function clientAddress() {
  return (await headers()).get('x-forwarded-for')?.split(',')[0].trim() || 'unknown';
}

/** 인증번호를 메일로 보낸다. 성공하면 빈 문자열, 아니면 화면에 보여줄 안내 */
export async function sendEmailCode(email: string): Promise<string> {
  try {
    const response = await api('/auth/email-code', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Client-IP': await clientAddress() },
      // 메일 서버의 답을 기다리느라 다른 요청보다 오래 걸린다.
      body: JSON.stringify({ email }), signal: AbortSignal.timeout(20_000),
    });
    if (response.ok) return '';
    const error = await response.json().catch(() => null) as { message?: string } | null;
    return error?.message ?? '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
  } catch {
    return '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

export async function authenticate(
  mode: 'login' | 'register',
  next: string,
  _previous: string,
  form: FormData,
): Promise<string> {
  const username = form.get('username');
  const password = form.get('password');
  const nickname = form.get('nickname');
  if (typeof username !== 'string' || typeof password !== 'string'
      || username.length > 24 || password.length > 128 || (typeof nickname === 'string' && nickname.length > 20)) {
    return '입력한 아이디, 비밀번호, 닉네임을 확인해 주세요.';
  }

  let session: AccountSession;
  try {
    const response = await api(mode === 'register' ? '/auth/register' : '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Client-IP': await clientAddress() },
      body: JSON.stringify({ username, password, nickname, email: form.get('email'), code: form.get('code') }),
    });
    if (response.status >= 500) return '로그인 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
    if (!response.ok) {
      const error = await response.json() as { message?: string };
      return error.message ?? '입력 정보를 확인해 주세요.';
    }
    session = await response.json() as AccountSession;
  } catch {
    return '로그인 서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }

  const jar = await cookies();
  jar.set(sessionCookie, session.token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.SITE_URL?.startsWith('https://') ?? false,
    path: '/',
    expires: new Date(session.expiresAt),
  });
  redirect(internalPath(next, '/me'));
}

/** 성공하면 빈 문자열, 아니면 화면에 보여줄 안내 */
export async function changePassword(current: string, next: string): Promise<string> {
  const authorization = await sessionAuthorization();
  if (!authorization) return '다시 로그인해 주세요.';
  try {
    const response = await api('/auth/password', {
      method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ current, next }),
    });
    if (response.ok) return '';
    const error = await response.json().catch(() => null) as { message?: string } | null;
    return response.status < 500 && error?.message ? error.message : '비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
  } catch {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
}

/** 성공하면 빈 문자열, 아니면 화면에 보여줄 안내 */
export async function changeNickname(nickname: string): Promise<string> {
  const authorization = await sessionAuthorization();
  if (!authorization) return '다시 로그인해 주세요.';
  try {
    const response = await api('/auth/nickname', {
      method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ nickname }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null) as { message?: string } | null;
      return response.status < 500 && error?.message ? error.message : '닉네임을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  } catch {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  revalidatePath('/', 'layout');
  return '';
}

/** 탈퇴하면 첫 화면으로 가고, 실패하면 화면에 보여줄 안내를 돌려준다. */
export async function withdraw(password: string): Promise<string> {
  const authorization = await sessionAuthorization();
  if (!authorization) return '다시 로그인해 주세요.';
  try {
    const response = await api('/auth/withdraw', {
      method: 'POST', headers: { ...authorization, 'Content-Type': 'application/json' }, body: JSON.stringify({ password }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null) as { message?: string } | null;
      return response.status < 500 && error?.message ? error.message : '탈퇴하지 못했어요. 잠시 후 다시 시도해 주세요.';
    }
  } catch {
    return '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.';
  }
  (await cookies()).delete(sessionCookie);
  revalidatePath('/', 'layout');
  redirect('/');
}

export async function signOut() {
  const headers = await sessionAuthorization();
  if (headers) {
    try {
      await api('/auth/logout', { method: 'POST', headers });
    } catch {
      // The local session can still be cleared while the API is temporarily unavailable.
    }
  }
  (await cookies()).delete(sessionCookie);
  redirect('/');
}
