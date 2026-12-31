import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { loginPath } from '../../../lib/return-path';
import { getViewer } from '../../../lib/session';
import { CupForm } from '../cup-form';
import '../worldcups.css';

export const metadata: Metadata = { title: '월드컵 만들기', robots: { index: false } };

export default async function NewWorldcup() {
  const viewer = await getViewer();
  if (!viewer) redirect(loginPath('/worldcups/new'));
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main cup-form-main">
      <header className="page-heading"><h1>월드컵 만들기</h1><p>주제와 후보를 정하면 누구나 할 수 있는 월드컵이 돼요.</p></header>
      <CupForm accountId={viewer.id} cup={null} />
    </main>
  </>;
}
