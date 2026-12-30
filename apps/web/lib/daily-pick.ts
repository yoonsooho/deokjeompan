import type { AnimeCard } from '@cutlog/contracts';

/** 퀴즈가 있는 작품 중 오늘의 작품. 한국 시간 자정에 바뀌고, 하루 동안은 누구에게나 같다. */
export function dailyPick(works: AnimeCard[], now = Date.now()): AnimeCard | undefined {
  const day = Math.floor((now + 9 * 60 * 60 * 1000) / 86_400_000);
  const candidates = works.filter((work) => work.hasQuiz).sort((a, b) => (a.slug < b.slug ? -1 : 1));
  // 이웃한 작품이 연달아 나오지 않게 건너뛰며 고른다. 작품 수와 공약수가 없으면 모든 작품이 한 번씩 돌아온다.
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const step = [7, 11, 13, 17, 1].find((value) => gcd(value, candidates.length) === 1) ?? 1;
  return candidates[(day * step) % candidates.length];
}
