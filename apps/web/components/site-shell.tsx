import { Search } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export function Brand() {
  return <Link className="brand" href="/" aria-label="덕점판 홈">
    <Image className="brand-icon" src="/mark.svg" alt="" width={40} height={40} unoptimized />
    <span>덕<span>점판</span></span>
  </Link>;
}

export function SearchForm({ initialQuery = '' }: { initialQuery?: string }) {
  return <form className="search" action="/#works" role="search">
    <Search size={18} aria-hidden="true" />
    <input name="q" type="search" aria-label="작품 검색" placeholder="작품을 검색해 보세요" maxLength={120} defaultValue={initialQuery} />
    <button className="sr-only" type="submit">검색</button>
  </form>;
}

export type Section = 'episodes' | 'board' | 'quiz';

export function Header({ query, current, signedIn = false, unread = 0 }: { query?: string; current?: Section; signedIn?: boolean; unread?: number }) {
  const mark = (section: Section) => current === section ? 'page' : undefined;
  return <header className="site-header">
    <div className="wrap header-inner">
      <Brand />
      <nav aria-label="주 메뉴">
        <Link href="/#works">작품 탐색</Link>
        <Link href="/episodes" aria-current={mark('episodes')}>전체 회차</Link>
        <Link href="/?sort=rating#works">평점 순위</Link>
        <Link href="/board" aria-current={mark('board')}>게시판</Link>
        <Link href="/quiz" aria-current={mark('quiz')}>퀴즈</Link>
        {signedIn ? <Link href={unread ? '/me?tab=news' : '/me'}>내 정보{unread > 0 && <span className="unread" aria-label={`새 소식 ${unread}개`}>{unread > 9 ? '9+' : unread}</span>}</Link> : <Link href="/login">로그인</Link>}
      </nav>
      <SearchForm initialQuery={query} />
    </div>
  </header>;
}

export function Footer() {
  return <footer className="site-footer">
    <div className="wrap footer-inner">
      <Brand />
      <p>작품 정보와 이미지 출처 <a href="https://anilist.co/">AniList</a> <span aria-hidden="true">·</span> 샘플 평점과 감상이 포함된 데모입니다.</p>
    </div>
  </footer>;
}
