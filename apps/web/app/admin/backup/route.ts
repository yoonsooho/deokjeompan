import { api } from '../../../lib/api';
import { back, errorMessage, ownRequest } from './form';

/** 백업 파일을 내려받는다. */
export async function POST(request: Request) {
  const headers = await ownRequest(request);
  if (!headers) return back('다시 로그인해 주세요.');
  const password = (await request.formData()).get('password');
  try {
    const response = await api('/admin/backup', {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }), signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) return back(await errorMessage(response));
    return new Response(response.body, { headers: {
      'Content-Type': 'application/octet-stream', 'Content-Disposition': response.headers.get('content-disposition') ?? 'attachment', 'Cache-Control': 'no-store',
    } });
  } catch {
    return back('백업을 만들지 못했어요. 잠시 후 다시 해 주세요.');
  }
}
