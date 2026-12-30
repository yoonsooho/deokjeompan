import Image from 'next/image';
import Link from 'next/link';
import type { EarnedBadge } from '@cutlog/contracts';
import { QuizBadge } from './quiz-badge';

export function BadgeGrid({ badges }: { badges: EarnedBadge[] }) {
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
