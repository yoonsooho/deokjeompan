import { api } from './api';
import { sessionAuthorization } from './session';

export type SendResult = { ok: true; body: { id?: string } | null } | { ok: false; /** 연결하지 못했으면 0 */ status: number; message: string };

/** 서버 액션에서 로그인한 회원의 요청을 API에 보낸다. 실패하면 화면에 보여줄 안내를 돌려준다. */
export async function send(path: string, method: string, body?: object): Promise<SendResult> {
  const headers = await sessionAuthorization();
  if (!headers) return { ok: false, status: 401, message: '로그인이 필요해요.' };
  try {
    const response = await api(path, { method, headers: { ...headers, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
    const result = response.status === 204 ? null : await response.json().catch(() => null) as { id?: string; message?: string } | null;
    if (response.ok) return { ok: true, body: result };
    if (response.status === 401) return { ok: false, status: 401, message: '로그인 세션이 만료됐어요. 다시 로그인해 주세요.' };
    return { ok: false, status: response.status, message: response.status < 500 && result?.message ? result.message : '요청에 실패했어요. 잠시 후 다시 시도해 주세요.' };
  } catch {
    return { ok: false, status: 0, message: '서버에 연결할 수 없어요. 잠시 후 다시 시도해 주세요.' };
  }
}
