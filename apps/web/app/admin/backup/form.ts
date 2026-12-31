import { api } from '../../../lib/api';
import { sessionAuthorization } from '../../../lib/session';

/** 화면으로 돌아가며 안내를 보여준다. 프록시 뒤에서도 맞게 상대 주소를 쓴다. */
export const back = (error: string) => go(`/admin?${new URLSearchParams({ view: 'backup', error })}`);
export const go = (location: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: location, ...headers } });

/**
 * 우리 화면에서 관리자가 보낸, 너무 크지 않은 요청인지 확인한다. 아니면 돌려보낼 답(Response)을 준다.
 * 본문을 읽기 전에 불러야 한다. 아무나 큰 파일을 보내 서버 메모리를 다 쓰게 할 수 있기 때문이다.
 */
export async function checkRequest(request: Request, maxSize: number): Promise<Response | { Authorization: string }> {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return back('다시 로그인해 주세요.');
  const headers = await sessionAuthorization();
  const response = headers && await api('/admin/backup', { headers }).catch(() => null);
  if (!headers || response?.status === 401) return back('다시 로그인해 주세요.');
  if (!response?.ok) return back(response ? await errorMessage(response) : '처리하지 못했어요. 잠시 후 다시 해 주세요.');
  const size = Number(request.headers.get('content-length') ?? NaN);
  if (!(size <= maxSize)) return back('파일이 너무 커요.');
  return headers;
}

export async function errorMessage(response: Response) {
  const body = await response.json().catch(() => null) as { message?: string } | null;
  return body?.message ?? '처리하지 못했어요. 잠시 후 다시 해 주세요.';
}
