import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { LogOut } from 'lucide-react';
import { redirect } from 'next/navigation';
import { BoardRow } from '../../components/board-row';
import { Duck } from '../../components/duck';
import { Pager } from '../../components/pager';
import { QuizBadge } from '../../components/quiz-badge';
import { SessionHeader } from '../../components/session-header';
import { loginPath } from '../../lib/return-path';
import { getMyBadges, getMyBoard, getViewer } from '../../lib/session';
import { signOut } from '../login/actions';
import { PasswordForm } from './password-form';
import '../board/board.css';

export const metadata: Metadata = { title: '내 정보', robots: { index: false } };

const tabs = [['', '내 뱃지'], ['reviews', '내 리뷰'], ['posts', '내 글']] as const;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export default async function Me({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const account = await getViewer();
  if (!account) redirect(loginPath('/me'));
  const params = await searchParams;
  const tab = tabs.find(([value]) => value === first(params.tab))?.[0] ?? '';

  return <>
    <SessionHeader />
    <main className="wrap badges-main">
      <header className="badges-heading">
        <div><h1>{account.nickname}</h1><p>아이디 {account.username}</p></div>
        <form action={signOut}>
          <button className="button button-ghost" type="submit"><LogOut size={16} aria-hidden="true" /> 로그아웃</button>
        </form>
      </header>
      <nav className="tabs" aria-label="내 정보">{tabs.map(([value, label]) =>
        <Link key={label} href={value ? `/me?tab=${value}` : '/me'} aria-current={value === tab ? 'page' : undefined}>{label}</Link>)}</nav>
      {tab ? <MyActivity type={tab} page={first(params.page) || '1'} /> : <MyBadges />}
      <PasswordForm />
    </main>
  </>;
}

async function MyBadges() {
  const badges = await getMyBadges();
  if (!badges.length) return <div className="empty-state"><Duck /><p>작품 퀴즈를 풀면 첫 뱃지를 받을 수 있어요.</p>
    <Link href="/quiz" className="button button-primary">작품 퀴즈 고르기</Link>
  </div>;
  return <ul className="badge-grid">
    {badges.map((badge) => <li className="badge-card" key={badge.animeSlug}>
      <div className="badge-cover"><Image src={badge.cover} alt="" fill sizes="75px" /></div>
      <div className="badge-info">
        <Link href={`/anime/${badge.animeSlug}`}>{badge.animeTitle}</Link>
        <QuizBadge badge={badge} />
        <p>{badge.total}문제 중 {badge.score}개 정답</p>
      </div>
    </li>)}
  </ul>;
}

async function MyActivity({ type, page }: { type: 'reviews' | 'posts'; page: string }) {
  const board = await getMyBoard(type, page);
  if (!board?.items.length) return <div className="empty-state"><Duck />
    <p>{type === 'reviews' ? '아직 남긴 리뷰가 없어요.' : '아직 쓴 글이 없어요.'}</p>
    <Link className="button button-primary" href={type === 'reviews' ? '/#works' : '/board/write'}>{type === 'reviews' ? '작품 둘러보기' : '글쓰기'}</Link>
  </div>;
  return <div className="board-main">
    <ul className="board-list">{board.items.map((item) => <BoardRow key={item.id} item={item} />)}</ul>
    <Pager page={board.page} hasNext={board.page < board.pageCount} label={`${board.page} / ${board.pageCount}`} link={(next) => `/me?tab=${type}&page=${next}`} />
  </div>;
}
