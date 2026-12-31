'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { markNewsSeen } from '../board/actions';

/**
 * 새 소식을 보여준 뒤에 본 것으로 표시한다. 메뉴의 숫자는 보는 동안 그대로 두고, 다른 화면으로 가면 사라진다.
 * 뒤로 가기는 브라우저가 기억해 둔 예전 화면(숫자가 있는)을 다시 보여주므로, 나갈 때 새로 받게 한다.
 */
export function MarkNewsSeen() {
  const router = useRouter();
  useEffect(() => {
    void markNewsSeen();
    return () => router.refresh();
  }, [router]);
  return null;
}
