import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { CirclePlay, ListFilter, MessageSquare, SearchX, Sparkles, Plus } from 'lucide-react';
import { JumpingDuck } from '../components/jumping-duck';
import { Pager, paginate } from '../components/pager';
import { Scenery } from '../components/scenery';
import { SessionHeader } from '../components/session-header';
import { Rating, ReviewCard } from '../components/reviews';
import { getAnime, getAnimeList, getRecentReviews } from '../lib/api';
import { dailyPick } from '../lib/daily-pick';
import { shorten } from '../lib/site';
import { getViewer } from '../lib/session';

const genres = ['판타지', '모험', '드라마', '미스터리', '음악', '액션'] as const;

// 검색어·정렬이 붙은 주소(?q=, ?sort=)도 홈 하나로 인식되게 한다.
export const metadata: Metadata = { alternates: { canonical: '/' } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function catalogLink(filters: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `/${query.size ? `?${query}` : ''}#works`;
}

export default async function Home({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 120);
  const requestedGenre = first(params.genre);
  const genre = genres.find((value) => value === requestedGenre) ?? '';
  const requestedSort = first(params.sort);
  const sort = ['rating', 'recent'].includes(requestedSort) ? requestedSort : '';
  const [viewer, works, recent, all] = await Promise.all([
    getViewer(),
    getAnimeList({ q, genre, sort }),
    getRecentReviews(),
    q || genre ? getAnimeList({ q: '', genre: '', sort: '' }) : null,
  ]);
  const pick = dailyPick(all ?? works ?? []);
  const featured = pick ? await getAnime(pick.slug) : null;
  // 관리자가 아직 옮기지 않은 영어 줄거리는 첫 화면에 보여주지 않는다.
  const tagline = featured && /[가-힣]/.test(featured.description) ? shorten(featured.description, 60) : '';
  const { items: shown, page, pageCount } = paginate(works ?? [], first(params.page), 24);
  const featureEpisode = featured?.episodes[0];

  return <>
    <SessionHeader query={q} />
    <main className="home-main">
      {featured && featureEpisode && <section className="hero" aria-labelledby="hero-title">
        <Scenery />
        <div className="wrap hero-inner"><div className="hero-content">
          <p className="eyebrow"><Sparkles size={16} aria-hidden="true" /> 오늘의 작품</p>
          <h1 id="hero-title" className={featured.title.length > 12 ? 'long-title' : undefined}>{featured.title}</h1>
          {tagline && <p className="hero-tagline">{tagline}</p>}
          <div className="hero-meta">
            <span>{featured.year}</span>
            <span className="meta-dot" aria-hidden="true" />
            <span>{featured.genres.join(' · ')}</span>
            <span className="meta-dot" aria-hidden="true" />
            <Rating {...featured} />
          </div>
          <div className="hero-actions">
            {viewer
              ? <Link className="button button-primary" href={`/anime/${featured.slug}`}><CirclePlay size={19} aria-hidden="true" /> 작품 보기</Link>
              : <Link className="button button-primary" href={`/anime/${featured.slug}/quiz`}><CirclePlay size={19} aria-hidden="true" /> 퀴즈 풀어 보기</Link>}
            <Link className="button button-ghost" href={`/anime/${featured.slug}/episodes/${featureEpisode.number}#review`}><MessageSquare size={17} aria-hidden="true" /> 1화 감상 남기기</Link>
          </div>
        </div>
        <div className="hero-stage">
          <Link className="hero-card" href={`/anime/${featured.slug}`} aria-label={`${featured.title} 작품 보기`}><Image src={featured.cover} alt="" fill sizes="260px" preload /></Link>
          <JumpingDuck />
        </div></div>
      </section>}
      <div className="wrap">
      {!viewer && !q && !genre && !sort && page === 1 && <ol className="how-to" aria-label="덕점판 이용 방법">
        <li><strong>퀴즈를 풀어요</strong><span>본 애니를 골라 5문제에 도전해요. 가입 없이도 돼요.</span></li>
        <li><strong>뱃지를 받아요</strong><span>맞힌 만큼 브론즈, 실버, 골드 뱃지가 생겨요.</span></li>
        <li><strong>감상을 남겨요</strong><span>뱃지를 달고 회차마다 평점과 이야기를 나눠요.</span></li>
      </ol>}
      <section id="works" className="catalog section" aria-labelledby="works-title">
        <div className="section-heading">
          <div>
            <h2 id="works-title">{q ? `“${q}” 검색 결과` : sort === 'rating' ? '평점 순위' : '작품 탐색'}</h2>
            <p>{q ? `${works?.length ?? 0}개 작품을 찾았어요.` : '작품을 골라 회차별 평점과 감상을 확인해 보세요.'}</p>
          </div>
          {sort === 'rating'
            ? <Link className="subtle-link" href={catalogLink({ q, genre })}><ListFilter size={17} aria-hidden="true" /> 기본 순서</Link>
            : <Link className="subtle-link" href={catalogLink({ q, genre, sort: 'rating' })}><ListFilter size={17} aria-hidden="true" /> 평점순 보기</Link>}
        </div>
        <div className="add-hint"><span>찾는 작품이 없나요? 직접 추가할 수 있어요.</span><Link className="button button-primary" href="/add"><Plus size={18} aria-hidden="true" /> 작품 추가</Link></div>
        <nav className="filters" aria-label="작품 장르">
          {['', ...genres].map((value) => <Link key={value || 'all'} className={value === genre ? 'chip active' : 'chip'} aria-current={value === genre ? 'true' : undefined} href={catalogLink({ q, genre: value, sort })}>{value || '전체'}</Link>)}
          {q && <Link className="chip clear-chip" href={catalogLink({ genre, sort })}>검색 초기화</Link>}
        </nav>
        {shown.length ? <div className="poster-grid">
          {shown.map((anime, index) => <Link className="poster-card" key={anime.slug} href={`/anime/${anime.slug}`}>
            <div className="poster-image-wrap">
              <Image src={anime.cover} alt="" fill sizes="(max-width: 520px) 45vw, (max-width: 850px) 30vw, 195px" />
              {sort === 'rating' && page === 1 && anime.count > 0 && index < 3 && <span className={`poster-rank rank-${index + 1}`}>{index + 1}위</span>}
              <span className="poster-score"><Rating {...anime} /></span>
            </div>
            <h3>{anime.title}</h3>
            <p>{anime.year} <span aria-hidden="true">·</span> {anime.genres[0]} <span aria-hidden="true">·</span> {anime.episodeCount}화</p>
          </Link>)}
        </div> : <div className="empty-state"><SearchX size={30} aria-hidden="true" /><p>{q ? `“${q}” 작품이 아직 없어요. 직접 찾아서 추가할 수 있어요.` : '조건에 맞는 작품이 없어요.'}</p>{q && <Link className="button button-primary" href={`/add?${new URLSearchParams({ q })}`}>작품 추가하기</Link>}<Link className="subtle-link" href="/#works">전체 작품 보기</Link></div>}
        <Pager page={page} hasNext={page < pageCount} label={`${page} / ${pageCount}`} link={(next) => catalogLink({ q, genre, sort, page: String(next) })} />
      </section>
      <section id="recent" className="section recent-section" aria-labelledby="recent-title">
        <div className="section-heading"><div><h2 id="recent-title">최근 감상</h2><p>다른 사람들은 어떤 장면을 기억하고 있을까요?</p></div><Link className="subtle-link" href="/board"><MessageSquare size={17} aria-hidden="true" /> 게시판 보기</Link></div>
        {recent?.length
          ? <div className="recent-grid">{recent.map((review) => <ReviewCard key={review.id} review={review} source={review} />)}</div>
          : <div className="empty-state"><p>아직 등록된 감상이 없어요.</p></div>}
      </section>
      </div>
    </main>
  </>;
}
