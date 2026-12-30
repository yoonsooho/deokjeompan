import type { AnimeCard } from '@cutlog/contracts';

/** 장르가 많이 겹치는 작품부터. 똑같이 겹치면 겹치지 않는 장르가 적고 평가가 많은 작품이 앞에 온다. */
export function similarWorks(target: Pick<AnimeCard, 'slug' | 'genres'>, works: AnimeCard[], limit = 6): AnimeCard[] {
  return works.filter((work) => work.slug !== target.slug)
    .map((work) => ({ work, shared: work.genres.filter((genre) => target.genres.includes(genre)).length }))
    .filter(({ shared }) => shared > 0)
    .sort((a, b) => b.shared - a.shared || a.work.genres.length - b.work.genres.length || b.work.count - a.work.count)
    .slice(0, limit).map(({ work }) => work);
}
