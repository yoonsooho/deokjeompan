import Link from 'next/link';
import { Duck } from '../../../components/duck';

/** 지워졌거나 가려진 티어표 안내 */
export function MissingTier({ title }: { title: string }) {
  return <main className="wrap fallback-main">
    <Duck mood="oops" />
    <h1>{title}</h1>
    <p>다른 티어표를 골라 보세요.</p>
    <Link className="button button-primary" href="/tiers">티어표 목록 보기</Link>
  </main>;
}
