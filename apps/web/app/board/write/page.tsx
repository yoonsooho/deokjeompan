import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { loginPath } from '../../../lib/return-path';
import { getViewer } from '../../../lib/session';
import { PostForm } from '../forms';
import '../board.css';

export const metadata: Metadata = { title: '글쓰기', robots: { index: false } };

export default async function WritePost() {
  if (!(await getViewer())) redirect(loginPath('/board/write'));
  return <>
    <SessionHeader current="board" />
    <main className="wrap calm-main board-main">
      <header className="page-heading"><h1>자유게시판 글쓰기</h1><p>애니 감상은 작품이나 회차 화면에서 남기면 애니 리뷰 탭에 올라와요.</p></header>
      <PostForm />
    </main>
  </>;
}
