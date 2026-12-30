import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { LogOut, Plus } from 'lucide-react';
import { redirect } from 'next/navigation';
import { BoardRow } from '../../components/board-row';
import { Duck } from '../../components/duck';
import { Pager } from '../../components/pager';
import { QuizBadge } from '../../components/quiz-badge';
import { SessionHeader } from '../../components/session-header';
import { loginPath } from '../../lib/return-path';
import { koreanTime } from '../../lib/date';
import { rankTitle } from '../../lib/rank-title';
import { getMyBadges, getMyBoard, getNotifications, getRanking, getViewer, getWatchlist } from '../../lib/session';
import { watchLabels } from '../../lib/watch-labels';
import { signOut } from '../login/actions';
import { MarkNewsSeen } from './mark-news-seen';
import { PasswordForm } from './password-form';
import { WithdrawForm } from './withdraw-form';
import '../board/board.css';

export const metadata: Metadata = { title: '내 정보', robots: { index: false } };

const tabs = [['', '내 뱃지'], ['list', '내 애니'], ['news', '새 소식'], ['reviews', '내 리뷰'], ['posts', '내 글']] as const;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

export default async function Me({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const account = await getViewer();
  if (!account) redirect(loginPath('/me'));
  const [params, { me }] = await Promise.all([searchParams, getRanking()]);
  const tab = tabs.find(([value]) => value === first(params.tab))?.[0] ?? '';

  return <>
    <SessionHeader />
    <main className="wrap badges-main">
      <header className="badges-heading">
        <div><h1>{account.nickname}</h1><p>아이디 {account.username}{account.openReports !== null && <> · <Link className="rank-link" href={account.openReports ? '/admin?view=reports' : '/admin'}>관리 화면{account.openReports > 0 && ` (신고 ${account.openReports})`}</Link></>}{me && <> · <Link className="rank-link" href="/quiz/ranking">{rankTitle(me.score)} · 덕력 {me.score}점 · {me.rank}위</Link></>}</p></div>
        <div className="me-actions">
          <Link className="button button-primary" href="/add"><Plus size={17} aria-hidden="true" /> 작품 추가</Link>
          <form action={signOut}>
            <button className="button button-ghost" type="submit"><LogOut size={16} aria-hidden="true" /> 로그아웃</button>
          </form>
        </div>
      </header>
      <nav className="tabs" aria-label="내 정보">{tabs.map(([value, label]) =>
        <Link key={label} href={value ? `/me?tab=${value}` : '/me'} aria-current={value === tab ? 'page' : undefined}>{label}{value === 'news' && account.unread > 0 && ` ${account.unread}`}</Link>)}</nav>
      {tab === 'list' ? <MyAnime /> : tab === 'news' ? <News /> : tab ? <MyActivity type={tab} page={first(params.page) || '1'} /> : <MyBadges />}
      <PasswordForm />
      {account.openReports === null && <WithdrawForm />}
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

async function MyAnime() {
  const list = await getWatchlist();
  if (!list.length) return <div className="empty-state"><Duck /><p>아직 목록이 비어 있어요. 작품 화면에서 “보고 싶어요”를 눌러 보세요.</p>
    <Link className="button button-primary" href="/#works">작품 둘러보기</Link></div>;
  return <>{watchLabels.map(([status, label]) => {
    const works = list.filter((item) => item.status === status);
    return works.length > 0 && <section key={status} className="my-anime"><h2>{label} {works.length}</h2>
      <ul>{works.map((item) => <li key={item.slug}><Link href={`/anime/${item.slug}`}>
        <span className="my-anime-cover"><Image src={item.cover} alt="" fill sizes="130px" /></span><strong>{item.title}</strong>
      </Link></li>)}</ul>
    </section>;
  })}</>;
}

async function News() {
  const news = await getNotifications();
  if (!news.length) return <div className="empty-state"><Duck /><p>아직 새 소식이 없어요. 내 리뷰나 글에 댓글이 달리면 여기에 알려드릴게요.</p></div>;
  return <>
    <MarkNewsSeen />
    <ul className="board-list news-list">{news.map((item) => <li key={item.id}>
      <Link className={item.unread ? 'board-row unread-row' : 'board-row'} href={`/board/${item.target.kind}/${item.target.id}`}>
        <span>{item.unread && <em>새 소식</em>}<strong>{item.nickname}</strong>님이 {item.type === 'reply' ? '내 댓글에 답글을' : <><b>{item.target.title}</b>에 댓글을</>} 남겼어요.</span>
        <p className="board-excerpt">{item.body}</p>
        <time dateTime={item.createdAt}>{koreanTime(item.createdAt)}</time>
      </Link>
    </li>)}</ul>
  </>;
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
