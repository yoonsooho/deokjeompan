import { api } from '../../../../lib/api';
import { sessionCookie } from '../../../../lib/session';
import { back, errorMessage, checkRequest, go } from '../form';

const wait = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

/** 백업 파일로 되살린다. API가 다시 켜질 때까지 기다렸다가 로그인 화면으로 보낸다. */
export async function POST(request: Request) {
  const headers = await checkRequest(request, 101 * 1024 * 1024);
  if (headers instanceof Response) return headers;
  const form = await request.formData();
  const file = form.get('file');
  if (!(file instanceof File) || !file.size) return back('백업 파일을 골라 주세요.');
  try {
    const response = await api('/admin/backup/restore', {
      method: 'POST', body: await file.arrayBuffer(), signal: AbortSignal.timeout(60_000),
      headers: { ...headers, 'Content-Type': 'application/octet-stream', 'X-Backup-Password': encodeURIComponent(String(form.get('password') ?? '')) },
    });
    if (!response.ok) return back(await errorMessage(response));
  } catch {
    return back('되살리지 못했어요. 잠시 후 다시 해 주세요.');
  }
  await wait(1500);
  for (let count = 0; count < 20; count++) {
    if (await api('/health').then(({ ok }) => ok, () => false)) break;
    await wait(1000);
  }
  // 백업에는 로그인 정보가 없어서 모두 다시 로그인한다.
  return go('/login', { 'Set-Cookie': `${sessionCookie}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax` });
}
