import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { loginPath } from '../../../lib/return-path';
import { getViewer } from '../../../lib/session';
import { TierForm } from '../tier-form';
import '../../worldcups/worldcups.css';
import '../tiers.css';

export const metadata: Metadata = { title: '새 티어표 만들기', robots: { index: false } };

export default async function NewTier() {
  const viewer = await getViewer();
  if (!viewer) redirect(loginPath('/tiers/new'));
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main cup-form-main">
      <header className="page-heading"><h1>새 티어표 만들기</h1><p>주제와 넣을 것을 정하면 누구나 해 볼 수 있어요. 줄은 하는 사람이 바꿀 수 있어요.</p></header>
      <TierForm accountId={viewer.id} tier={null} />
    </main>
  </>;
}
