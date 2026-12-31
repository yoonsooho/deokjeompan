import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionHeader } from '../../../../components/session-header';
import { loginPath } from '../../../../lib/return-path';
import { getTier, getViewer } from '../../../../lib/session';
import { tierPath } from '../../../../lib/tier';
import { TierForm } from '../../tier-form';
import '../../../worldcups/worldcups.css';
import '../../tiers.css';

export const metadata: Metadata = { title: '티어표 고치기', robots: { index: false } };

export default async function EditTier({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await getViewer();
  if (!viewer) redirect(loginPath(`${tierPath(id)}/edit`));
  const tier = await getTier(id);
  if (!tier) notFound();
  // 남의 것이거나 가려져서 고칠 수 없으면, 이유가 나오는 티어표 화면으로 보낸다.
  if (tier === 'hidden' || !tier.canEdit) redirect(tierPath(id));
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main cup-form-main">
      <header className="page-heading"><h1>티어표 고치기</h1><p>남겨 둔 것은 전에 보낸 링크에서도 그대로 보여요. 뺀 것만 사라져요.</p></header>
      <TierForm accountId={viewer.id} tier={tier} />
    </main>
  </>;
}
