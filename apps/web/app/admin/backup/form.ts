import { sessionAuthorization } from '../../../lib/session';

/** 화면으로 돌아가며 안내를 보여준다. 프록시 뒤에서도 맞게 상대 주소를 쓴다. */
export const back = (error: string) => go(`/admin?${new URLSearchParams({ view: 'backup', error })}`);
export const go = (location: string, headers: Record<string, string> = {}) => new Response(null, { status: 303, headers: { Location: location, ...headers } });

/** 우리 화면에서 보낸 요청일 때만 로그인 정보를 돌려준다. 서버 액션이 아니라서 직접 확인한다. */
export async function ownRequest(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return null;
  return sessionAuthorization();
}

export async function errorMessage(response: Response) {
  const body = await response.json().catch(() => null) as { message?: string } | null;
  return body?.message ?? '처리하지 못했어요. 잠시 후 다시 해 주세요.';
}
