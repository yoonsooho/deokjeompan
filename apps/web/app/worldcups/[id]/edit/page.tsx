import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionHeader } from '../../../../components/session-header';
import { loginPath } from '../../../../lib/return-path';
import { getViewer, getWorldcup } from '../../../../lib/session';
import { userCupPath } from '../../../../lib/worldcup';
import { CupForm } from '../../cup-form';
import '../../worldcups.css';

export const metadata: Metadata = { title: '월드컵 고치기', robots: { index: false } };

export default async function EditWorldcup({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(loginPath(`${userCupPath(id)}/edit`));
  const cup = await getWorldcup(id);
  if (!cup) notFound();
  // 남의 것이거나 가려져서 고칠 수 없으면, 이유가 나오는 월드컵 화면으로 보낸다.
  if (cup === 'hidden' || !cup.canEdit) redirect(userCupPath(id));
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main cup-form-main">
      <header className="page-heading"><h1>월드컵 고치기</h1><p>이름이나 사진만 고치면 전에 보낸 결과 링크도 그대로 쓸 수 있어요.</p></header>
      <CupForm accountId={viewer.id} cup={cup} />
    </main>
  </>;
}
