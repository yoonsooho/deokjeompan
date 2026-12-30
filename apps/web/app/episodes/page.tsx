import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SessionHeader } from '../../components/session-header';
import { Rating } from '../../components/reviews';
import { Pager, paginate } from '../../components/pager';
import { getAllEpisodes } from '../../lib/api';
import { shareCard } from '../../lib/site';
import './episodes.css';

export const metadata: Metadata = {
  title: '전체 회차 평점',
  description: '모든 애니의 회차별 평점을 한 화면에서 비교해 보세요.',
  alternates: { canonical: '/episodes' },
  ...shareCard('전체 회차 평점 | 덕점판', '모든 애니의 회차별 평점을 한 화면에서 비교해 보세요.'),
};

/** 평점에 따른 칸 색. 색만으로 구분하지 않도록 칸에는 점수도 함께 적는다. */
function level(average: number | null) {
  if (average === null) return 'none';
  if (average >= 9) return 'best';
  if (average >= 7) return 'good';
  if (average >= 5) return 'soso';
  return 'low';
}

const legend = [['best', '9점 이상'], ['good', '7점대~8점대'], ['soso', '5점대~6점대'], ['low', '5점 미만'], ['none', '아직 없음']] as const;

export default async function AllEpisodes({ searchParams }: { searchParams: Promise<{ rated?: string | string[]; page?: string | string[] }> }) {
  const params = await searchParams;
  const rated = params.rated === '1';
  const all = (await getAllEpisodes() ?? [])
    // 평점이 있는 회차가 많은 작품부터
    .map((anime) => ({ ...anime, ratedCount: anime.episodes.filter((episode) => episode.count > 0).length }))
    .sort((a, b) => b.ratedCount - a.ratedCount)
    .map((anime) => ({ ...anime, episodes: rated ? anime.episodes.filter((episode) => episode.count > 0) : anime.episodes }))
    .filter((anime) => anime.episodes.length > 0);
  const { items: works, page, pageCount } = paginate(all, String(params.page ?? ''), 20);

  return <>
    <SessionHeader current="episodes" />
    <main className="wrap calm-main">
      <header className="page-heading">
        <h1>전체 회차</h1>
        <p>모든 애니의 회차별 평점이에요. 칸을 누르면 그 회차의 감상을 볼 수 있어요.</p>
      </header>
      <div className="episodes-tools">
        <nav className="tabs" aria-label="회차 범위">
          <Link href="/episodes" aria-current={rated ? undefined : 'page'}>모든 회차</Link>
          <Link href="/episodes?rated=1" aria-current={rated ? 'page' : undefined}>평점 있는 회차만</Link>
        </nav>
        <ul className="legend" aria-label="칸 색 안내">{legend.map(([name, label]) => <li key={name}><i className={name} aria-hidden="true" />{label}</li>)}</ul>
      </div>
      {works.length ? works.map((anime) => <section className="episodes-row" key={anime.slug} aria-labelledby={`work-${anime.slug}`}>
        <Link className="episodes-work" href={`/anime/${anime.slug}`}>
          <span className="episodes-cover"><Image src={anime.cover} alt="" fill sizes="72px" /></span>
          <span><h2 id={`work-${anime.slug}`}>{anime.title}</h2><Rating {...anime} /></span>
        </Link>
        <ol className="episodes-tiles">{anime.episodes.map((episode) => <li key={episode.number}>
          <Link className={level(episode.average)} href={`/anime/${anime.slug}/episodes/${episode.number}`}
            aria-label={`${anime.title} ${episode.number}화, ${episode.average === null ? '평점 없음' : `평점 ${episode.average.toFixed(1)}점`}`}>
            <span>{episode.number}화</span><strong>{episode.average?.toFixed(1) ?? '–'}</strong>
          </Link>
        </li>)}</ol>
      </section>) : <div className="empty-state"><p>아직 평점이 있는 회차가 없어요.</p></div>}
      <Pager page={page} hasNext={page < pageCount} label={`${page} / ${pageCount}`} link={(next) => `/episodes?${new URLSearchParams({ ...(rated && { rated: '1' }), page: String(next) })}`} />
    </main>
  </>;
}
