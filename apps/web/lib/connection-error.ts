import { unstable_rethrow } from 'next/navigation';

/** 서버 액션에 닿지 못했을 때 보여줄 안내. 화면 옮기기(redirect)는 오류가 아니므로 그대로 넘긴다. */
export function connectionError(error: unknown): string {
  unstable_rethrow(error);
  return '서버에 연결할 수 없어요. 인터넷 연결을 확인하고 다시 해 주세요.';
}
