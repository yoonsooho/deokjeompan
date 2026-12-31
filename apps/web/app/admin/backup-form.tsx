'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';

/** 파일을 내려받으면 화면이 그대로 남으므로, 앞에서 난 오류 문구를 직접 지운다. */
export function BackupForm({ children }: { children: ReactNode }) {
  const router = useRouter();
  return <form action="/admin/backup" method="post" onSubmit={() => setTimeout(() => router.replace('/admin?view=backup', { scroll: false }))}>{children}</form>;
}
