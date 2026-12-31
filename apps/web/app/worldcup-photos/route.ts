import { api } from '../../lib/api';
import { maxPhotoBytes } from '../../lib/photo-upload';
import { fitsIn, fromOurSite } from '../../lib/request';
import { sessionAuthorization } from '../../lib/session';

const failure = (status: number, message: string) => Response.json({ message }, { status, headers: { 'Cache-Control': 'no-store' } });

/** 월드컵 사진 한 장을 API에 전해 준다. 보낸 곳, 로그인, 크기는 본문을 읽기 전에 확인한다. */
export async function POST(request: Request) {
  if (!fromOurSite(request)) return failure(403, '덕점판 화면에서 다시 올려 주세요.');
  const headers = await sessionAuthorization();
  if (!headers) return failure(401, '로그인이 끊겼어요. 다시 로그인해 주세요.');
  if (!fitsIn(request, maxPhotoBytes)) return failure(413, '사진이 너무 커요. 한 장에 1MB까지 올릴 수 있어요.');
  try {
    const response = await api('/worldcup-photos', {
      method: 'POST', body: await request.arrayBuffer(), signal: AbortSignal.timeout(50_000),
      headers: { ...headers, 'Content-Type': 'application/octet-stream' },
    });
    const body = await response.json().catch(() => null) as { id?: string; message?: string } | null;
    if (response.status === 401) return failure(401, '로그인이 끊겼어요. 다시 로그인해 주세요.');
    if (!response.ok || !body?.id) return failure(response.ok ? 502 : response.status, body?.message ?? '사진을 올리지 못했어요. 잠시 후 다시 해 주세요.');
    return Response.json({ id: body.id }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return failure(502, '사진을 올리지 못했어요. 잠시 후 다시 해 주세요.');
  }
}
