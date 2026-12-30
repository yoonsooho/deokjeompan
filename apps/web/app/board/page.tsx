import type { Metadata } from 'next';
import Link from 'next/link';
import { PenLine, Search } from 'lucide-react';
import { BoardRow } from '../../components/board-row';
import { Duck } from '../../components/duck';
import { Pager } from '../../components/pager';
import { SessionHeader } from '../../components/session-header';
import { getAnimeList, getBoard } from '../../lib/api';
import { shareCard } from '../../lib/site';
import './board.css';

export const metadata: Metadata = {
  title: '게시판',
  description: '애니 리뷰와 자유로운 이야기를 함께 보고 댓글을 나눠 보세요.',
  alternates: { canonical: '/board' },
  ...shareCard('게시판 | 덕점판', '애니 리뷰와 자유로운 이야기를 함께 보고 댓글을 나눠 보세요.'),
};

const tabs = [['', '전체'], ['reviews', '애니 리뷰'], ['posts', '자유게시판']] as const;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

function boardLink(filters: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `/board${query.size ? `?${query}` : ''}`;
}

export default async function Board({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const type = tabs.find(([value]) => value === first(params.type))?.[0] ?? '';
  const works = type === 'reviews' ? await getAnimeList({ q: '', genre: '', sort: '' }) ?? [] : [];
  const work = works.find((anime) => anime.slug === first(params.anime));
  const requested = first(params.episode);
  const episode = work && /^\d+$/.test(requested) && Number(requested) <= work.episodeCount ? requested : '';
  const q = first(params.q).trim().slice(0, 100);
  const sort = first(params.sort) === 'popular' ? 'popular' : '';
  const filters = { type, anime: work?.slug ?? '', episode, q, sort };
  const board = await getBoard({ ...filters, page: first(params.page) || '1' });

  return <>
    <SessionHeader current="board" />
    <main className="wrap calm-main board-main">
      <header className="page-heading board-heading">
        <div><h1>게시판</h1><p>애니 리뷰와 자유로운 이야기를 한곳에서 보고 댓글을 나눠요.</p></div>
        <Link className="button button-primary" href="/board/write"><PenLine size={18} aria-hidden="true" /> 글쓰기</Link>
      </header>
      <nav className="tabs" aria-label="게시판 종류">{tabs.map(([value, label]) =>
        <Link key={label} href={boardLink({ type: value, q, sort })} aria-current={value === type ? 'page' : undefined}>{label}</Link>)}</nav>
      <form className="board-search" action="/board" role="search">
        {type && <input type="hidden" name="type" value={type} />}{sort && <input type="hidden" name="sort" value={sort} />}
        <input name="q" type="search" aria-label="게시판 검색" placeholder="제목, 내용, 작품 이름으로 찾기" maxLength={100} defaultValue={q} />
        <button className="button button-ghost" type="submit"><Search size={17} aria-hidden="true" /> 찾기</button>
      </form>
      {type === 'reviews' && <form className="board-filter" action="/board">
        <input type="hidden" name="type" value="reviews" />{q && <input type="hidden" name="q" value={q} />}{sort && <input type="hidden" name="sort" value={sort} />}
        <label>작품 <select key={filters.anime} name="anime" defaultValue={filters.anime}>
          <option value="">모든 작품</option>{works.map((anime) => <option key={anime.slug} value={anime.slug}>{anime.title}</option>)}
        </select></label>
        {work && <label>회차 <select key={`${work.slug}-${episode}`} name="episode" defaultValue={episode}>
          <option value="">모든 회차</option><option value="0">작품 전체 감상</option>
          {Array.from({ length: work.episodeCount }, (_, index) => <option key={index} value={index + 1}>{index + 1}화</option>)}
        </select></label>}
        <button className="button button-ghost" type="submit">보기</button>
      </form>}
      <nav className="board-sort" aria-label="정렬">
        <Link href={boardLink({ ...filters, sort: '' })} aria-current={sort ? undefined : 'true'}>최신순</Link>
        <Link href={boardLink({ ...filters, sort: 'popular' })} aria-current={sort ? 'true' : undefined}>인기순</Link>
      </nav>
      {board?.items.length ? <ul className="board-list">{board.items.map((item) => <BoardRow key={`${item.kind}-${item.id}`} item={item} />)}</ul>
        : <div className="empty-state"><Duck /><p>{q ? `“${q}”에 맞는 글이 없어요.` : type === 'reviews' ? '조건에 맞는 감상이 아직 없어요.' : '아직 글이 없어요. 첫 글을 남겨 보세요.'}</p></div>}
      {board && <Pager page={board.page} hasNext={board.page < board.pageCount} label={`${board.page} / ${board.pageCount}`} link={(page) => boardLink({ ...filters, page: String(page) })} />}
    </main>
  </>;
}
