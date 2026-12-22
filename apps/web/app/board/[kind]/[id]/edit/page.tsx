import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { SessionHeader } from '../../../../../components/session-header';
import { loginPath } from '../../../../../lib/return-path';
import { getBoardItem, getViewer } from '../../../../../lib/session';
import { PostForm } from '../../../forms';
import '../../../board.css';

export const metadata: Metadata = { title: '글 수정', robots: { index: false } };

export default async function EditPost({ params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params;
  if (kind !== 'posts') notFound();
  if (!(await getViewer())) redirect(loginPath(`/board/posts/${id}/edit`));
  const detail = await getBoardItem(kind, id);
  if (!detail?.canEdit || detail.item.kind !== 'posts') notFound();
  return <>
    <SessionHeader current="board" />
    <main className="wrap calm-main board-main">
      <header className="page-heading"><h1>글 수정</h1></header>
      <PostForm id={detail.item.id} title={detail.item.title} body={detail.item.body} />
    </main>
  </>;
}
