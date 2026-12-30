import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import type { QuizDraft } from '@cutlog/contracts';
import { SessionHeader } from '../../../../components/session-header';
import { api } from '../../../../lib/api';
import { loginPath } from '../../../../lib/return-path';
import { sessionAuthorization } from '../../../../lib/session';
import { QuizEditor } from './quiz-editor';
import '../../admin.css';

export const metadata: Metadata = { title: '퀴즈 만들기', robots: { index: false } };

export default async function QuizEditorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const headers = await sessionAuthorization();
  const response = headers && await api(`/admin/anime/${encodeURIComponent(slug)}/quiz`, { headers });
  if (!response || response.status === 401) redirect(loginPath(`/admin/quiz/${slug}`));
  // 관리자가 아니거나 없는 작품이면 없는 페이지로 보여준다.
  if (response.status === 403 || response.status === 404) notFound();
  if (!response.ok) throw new Error(`Unable to load quiz draft (${response.status})`);
  const draft = await response.json() as QuizDraft;

  return <>
    <SessionHeader />
    <main className="wrap calm-main quiz-editor-main">
      <nav className="breadcrumbs" aria-label="현재 위치">
        <Link href="/admin?view=list">등록한 작품</Link><span aria-hidden="true">/</span><span aria-current="page">{draft.title}</span>
      </nav>
      <header className="page-heading">
        <h1>{draft.questions.length && !draft.prepared ? '퀴즈 고치기' : '퀴즈 만들기'}</h1>
        <p>문제 5개와 보기를 적어 주세요. 문제와 보기 순서는 풀 때마다 자동으로 섞여요. 저장하면 이 작품은 퀴즈를 풀어야 새 리뷰를 쓸 수 있어요.</p>
      </header>
      {draft.prepared && <p className="form-status success">이 작품은 준비된 문제가 있어서 미리 채워 뒀어요. 확인하고 저장하면 바로 쓸 수 있어요.</p>}
      <QuizEditor draft={draft} />
    </main>
  </>;
}
