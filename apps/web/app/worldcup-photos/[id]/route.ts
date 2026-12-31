import { api } from '../../../lib/api';
import { sessionAuthorization } from '../../../lib/session';

const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } });

/** 월드컵 사진 보기. 가려졌거나 아직 붙지 않은 사진은 API가 볼 수 있는 사람에게만 준다. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\w-]{1,64}$/.test(id)) return missing();
  const headers = await sessionAuthorization();
  const response = await api(`/worldcup-photos/${id}`, headers ? { headers } : undefined).catch(() => null);
  if (!response?.ok) return missing();
  return new Response(response.body, { headers: {
    'Content-Type': 'image/webp',
    // 기기에 기억시켜도 되는지는 API가 정한다. 말이 없으면 기억시키지 않는다.
    'Cache-Control': response.headers.get('cache-control') ?? 'no-store',
  } });
}
