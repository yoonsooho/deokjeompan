import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BadgeGrid } from '../../../components/badge-grid';
import { BoardRow } from '../../../components/board-row';
import { Duck } from '../../../components/duck';
import { Pager } from '../../../components/pager';
import { SessionHeader } from '../../../components/session-header';
import { getProfile } from '../../../lib/api';
import { rankTitle } from '../../../lib/rank-title';
import { userPath } from '../../../lib/user-path';
import '../../board/board.css';

type Props = { params: Promise<{ nickname: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

// 개인 페이지라 검색엔진에는 나오지 않게 한다.
export const metadata: Metadata = { title: '회원 프로필', robots: { index: false } };

export default async function ProfilePage({ params, searchParams }: Props) {
  const page = (await searchParams).page;
  const profile = await getProfile(decodeURIComponent((await params).nickname), typeof page === 'string' ? page : '1');
  if (!profile) notFound();
  const { nickname, ranking, badges, board } = profile;
  return <>
    <SessionHeader />
    <main className="wrap calm-main badges-main">
      <header className="badges-heading"><div><h1>{nickname}</h1>
        <p>{ranking ? <Link className="rank-link" href="/quiz/ranking">{rankTitle(ranking.score)} · 덕력 {ranking.score}점 · {ranking.rank}위</Link> : '아직 덕력을 모으는 중이에요.'}</p></div></header>
      {badges.length > 0 && <section className="profile-section"><h2>뱃지 {badges.length}</h2><BadgeGrid badges={badges} /></section>}
      <section className="profile-section board-main"><h2>리뷰와 글 {board.total}</h2>
        {board.items.length ? <ul className="board-list">{board.items.map((item) => <BoardRow key={item.id} item={item} />)}</ul>
          : <div className="empty-state"><Duck /><p>아직 남긴 리뷰나 글이 없어요.</p></div>}
        <Pager page={board.page} hasNext={board.page < board.pageCount} label={`${board.page} / ${board.pageCount}`} link={(next) => `${userPath(nickname)}?page=${next}`} />
      </section>
    </main>
  </>;
}
