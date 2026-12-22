import type { Metadata } from 'next';
import Link from 'next/link';
import { MessageCircle, PenLine } from 'lucide-react';
import type { BoardItem } from '@cutlog/contracts';
import { Duck } from '../../components/duck';
import { QuizBadge } from '../../components/quiz-badge';
import { Rating } from '../../components/reviews';
import { SessionHeader } from '../../components/session-header';
import { getAnimeList, getBoard } from '../../lib/api';
import { koreanTime } from '../../lib/date';
import './board.css';

export const metadata: Metadata = {
  title: '게시판',
  description: '애니 리뷰와 자유로운 이야기를 함께 보고 댓글을 나눠 보세요.',
  alternates: { canonical: '/board' },
};

const tabs = [['', '전체'], ['reviews', '애니 리뷰'], ['posts', '자유게시판']] as const;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function boardLink(filters: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `/board${query.size ? `?${query}` : ''}`;
}

function BoardRow({ item }: { item: BoardItem }) {
  const review = item.kind === 'reviews';
  return <li><Link className="board-row" href={`/board/${item.kind}/${item.id}`}>
    <span className="board-row-top">
      <span className={`board-tag ${item.kind}`}>{review ? '애니 리뷰' : '자유'}</span>
      {review && <Rating average={item.rating} count={1} />}
    </span>
    <h2>{review ? `${item.animeTitle}${item.episode ? ` ${item.episode}화` : ' 전체 감상'}` : item.title}</h2>
    <p className="board-excerpt">{review ? item.spoiler ? '스포일러가 포함된 감상이에요. 눌러서 확인해 보세요.' : item.comment : item.body}</p>
    <span className="board-meta">
      <strong>{item.nickname}</strong>
      {review && item.badge && <QuizBadge badge={item.badge} compact />}
      {review && item.sample && <span>샘플</span>}
      <time dateTime={review ? item.updatedAt : item.createdAt}>{koreanTime(review ? item.updatedAt : item.createdAt)}</time>
      <span className="board-comments"><MessageCircle size={16} aria-hidden="true" /> 댓글 {item.commentCount}</span>
    </span>
  </Link></li>;
}

export default async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const type = tabs.find(([value]) => value === first(params.type))?.[0] ?? '';
  const works = type === 'reviews' ? await getAnimeList({ q: '', genre: '', sort: '' }) ?? [] : [];
  const work = works.find((anime) => anime.slug === first(params.anime));
  const requested = first(params.episode);
  const episode = work && /^\d+$/.test(requested) && Number(requested) <= work.episodeCount ? requested : '';
  const filters = { type, anime: work?.slug ?? '', episode };
  const board = await getBoard({ ...filters, page: first(params.page) || '1' });

  return <>
    <SessionHeader current="board" />
    <main className="wrap calm-main board-main">
      <header className="page-heading board-heading">
        <div><h1>게시판</h1><p>애니 리뷰와 자유로운 이야기를 한곳에서 보고 댓글을 나눠요.</p></div>
        <Link className="button button-primary" href="/board/write"><PenLine size={18} aria-hidden="true" /> 글쓰기</Link>
      </header>
      <nav className="tabs" aria-label="게시판 종류">{tabs.map(([value, label]) =>
        <Link key={label} href={boardLink({ type: value })} aria-current={value === type ? 'page' : undefined}>{label}</Link>)}</nav>
      {type === 'reviews' && <form className="board-filter" action="/board">
        <input type="hidden" name="type" value="reviews" />
        <label>작품 <select key={filters.anime} name="anime" defaultValue={filters.anime}>
          <option value="">모든 작품</option>{works.map((anime) => <option key={anime.slug} value={anime.slug}>{anime.title}</option>)}
        </select></label>
        {work && <label>회차 <select key={`${work.slug}-${episode}`} name="episode" defaultValue={episode}>
          <option value="">모든 회차</option><option value="0">작품 전체 감상</option>
          {Array.from({ length: work.episodeCount }, (_, index) => <option key={index} value={index + 1}>{index + 1}화</option>)}
        </select></label>}
        <button className="button button-ghost" type="submit">보기</button>
      </form>}
      {board?.items.length ? <ul className="board-list">{board.items.map((item) => <BoardRow key={`${item.kind}-${item.id}`} item={item} />)}</ul>
        : <div className="empty-state"><Duck /><p>{type === 'reviews' ? '조건에 맞는 감상이 아직 없어요.' : '아직 글이 없어요. 첫 글을 남겨 보세요.'}</p></div>}
      {board && board.pageCount > 1 && <nav className="pager" aria-label="페이지">
        {board.page > 1 ? <Link className="button button-ghost" href={boardLink({ ...filters, page: String(board.page - 1) })}>이전</Link> : <span />}
        <span>{board.page} / {board.pageCount}</span>
        {board.page < board.pageCount ? <Link className="button button-ghost" href={boardLink({ ...filters, page: String(board.page + 1) })}>다음</Link> : <span />}
      </nav>}
    </main>
  </>;
}
