import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { ListVideo, MessageSquare } from 'lucide-react';
import { notFound } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { Rating, ReviewList } from '../../../components/reviews';
import { ReviewAccess } from '../../../components/review-access';
import { getAnime, getAnimeList } from '../../../lib/api';
import { loginPath } from '../../../lib/return-path';
import { getViewer, getWatchlist } from '../../../lib/session';
import { similarWorks } from '../../../lib/similar';
import { shareCard, shorten, siteUrl } from '../../../lib/site';
import { WatchButtons } from './watch-buttons';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const anime = await getAnime((await params).slug);
  if (!anime) return {};
  const title = `${anime.title} 평점과 감상`;
  const score = anime.average === null ? '' : `평점 ${anime.average.toFixed(1)}점 (${anime.count}명). `;
  const description = shorten(score + anime.description);
  return { title, description, alternates: { canonical: `/anime/${anime.slug}` }, ...shareCard(title, description, anime.cover) };
}

export default async function AnimePage({ params }: Props) {
  const anime = await getAnime((await params).slug);
  if (!anime) notFound();
  const [viewer, watchlist, works] = await Promise.all([getViewer(), getWatchlist(), getAnimeList({ q: '', genre: '', sort: '' })]);
  const similar = similarWorks(anime, works ?? []);
  // 검색엔진이 작품과 평점을 읽을 수 있는 형식(schema.org). '<'를 바꿔야 줄거리 글자가 스크립트를 깨지 못한다.
  const structured = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'TVSeries',
    name: anime.title,
    alternateName: anime.originalTitle,
    url: `${siteUrl()}/anime/${anime.slug}`,
    image: new URL(anime.cover, siteUrl()).href,
    description: anime.description,
    genre: anime.genres,
    numberOfEpisodes: anime.episodeCount,
    ...(anime.average !== null && {
      aggregateRating: { '@type': 'AggregateRating', ratingValue: anime.average, ratingCount: anime.count, bestRating: 10, worstRating: 1 },
    }),
  }).replace(/</g, '\\u003c');

  return <>
    <SessionHeader />
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structured }} />
    <main className="wrap detail-main">
      <nav className="breadcrumbs" aria-label="현재 위치"><Link href="/#works">작품 탐색</Link><span aria-hidden="true">/</span><span aria-current="page">{anime.title}</span></nav>
      <section className="detail-intro" aria-labelledby="detail-title">
        <div className="detail-cover"><Image src={anime.cover} alt="" fill sizes="(max-width: 560px) 120px, 205px" preload /></div>
        <div className="detail-description">
          <p className="original-title">{anime.originalTitle}</p>
          <h1 id="detail-title">{anime.title}</h1>
          <ul className="detail-meta"><li>{anime.year}</li><li>{anime.genres.join(' · ')}</li><li>{anime.episodeCount}화</li></ul>
          <p className="synopsis">{anime.description}</p>
          <div className="detail-actions">
            <span className="score-panel"><Rating {...anime} /><span>{anime.count}명 참여</span></span>
            <Link className="button button-primary" href="#episodes"><ListVideo size={19} aria-hidden="true" /> 회차 고르기</Link>
            {anime.hasQuiz && <Link className="button button-ghost" href={`/anime/${anime.slug}/quiz`}>작품 퀴즈</Link>}
          </div>
          <WatchButtons key={anime.slug} slug={anime.slug} initial={watchlist.find((item) => item.slug === anime.slug)?.status ?? null}
            joinHref={viewer ? null : loginPath(`/anime/${anime.slug}`)} />
        </div>
      </section>
      <section className="section" id="episodes" aria-labelledby="episodes-title">
        <div className="section-heading"><div><h2 id="episodes-title">회차별 평점</h2><p>회차를 선택하면 감상을 읽거나 평가를 남길 수 있어요.</p></div></div>
        <div className="episode-grid">{anime.episodes.map((episode) => <Link className={episode.count ? 'episode-card cleared' : 'episode-card'} key={episode.number} href={`/anime/${anime.slug}/episodes/${episode.number}`}>
          <strong>{episode.number}화</strong><Rating {...episode} />
        </Link>)}</div>
      </section>
      <div className="discussion-grid section">
        <section aria-labelledby="discussion-title">
          <div className="section-heading"><div><h2 id="discussion-title"><MessageSquare size={23} aria-hidden="true" /> 작품 감상</h2><p>작품 전체를 본 시청자의 감상이에요.</p></div></div>
          <ReviewList reviews={anime.reviews} />
        </section>
        <ReviewAccess slug={anime.slug} hasQuiz={anime.hasQuiz} />
      </div>
      {similar.length > 0 && <section className="section my-anime" aria-labelledby="similar-title">
        <h2 id="similar-title">비슷한 작품</h2>
        <ul>{similar.map((work) => <li key={work.slug}><Link href={`/anime/${work.slug}`}>
          <span className="my-anime-cover"><Image src={work.cover} alt="" fill sizes="170px" /></span><strong>{work.title}</strong>
        </Link></li>)}</ul>
      </section>}
    </main>
  </>;
}
