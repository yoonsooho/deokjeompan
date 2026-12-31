import Link from 'next/link';
import { LockKeyhole } from 'lucide-react';
import { getMyReview } from '../lib/api';
import { getMyBadges, getViewer, sessionAuthorization } from '../lib/session';
import { loginPath, reviewPath } from '../lib/return-path';
import { ReviewForm } from './review-form';

export async function ReviewAccess({ slug, hasQuiz, episode = null }: { slug: string; hasQuiz: boolean; episode?: number | null }) {
  const account = await getViewer();
  const next = reviewPath(slug, episode);
  const badge = account && (await getMyBadges()).find((item) => item.animeSlug === slug);
  // 퀴즈가 없는 작품(AniList에서 가져온 작품)은 로그인만 하면 바로 쓸 수 있다.
  // 퀴즈가 생기기 전에 쓴 내 리뷰도 고치고 지울 수 있다.
  const headers = account ? await sessionAuthorization() : null;
  const existing = headers ? await getMyReview(slug, episode, headers) : null;
  const canReview = account && (badge || !hasQuiz || existing);

  return <section id="review" aria-labelledby="review-title">
    {account && canReview ? <ReviewForm slug={slug} episode={episode} nickname={account.nickname} badge={badge || null} existing={existing} /> :
      <div className="review-form review-gate">
        <div className="form-heading"><LockKeyhole size={20} aria-hidden="true" /><h2 id="review-title">평점과 감상 남기기</h2></div>
        <p>{hasQuiz ? '이 작품의 퀴즈를 마치면 작품과 회차에 평점과 감상을 남길 수 있어요.' : '로그인하면 작품과 회차에 평점과 감상을 남길 수 있어요.'}</p>
        <Link className="button button-primary" href={account || hasQuiz
          ? `/anime/${encodeURIComponent(slug)}/quiz?${new URLSearchParams({ next })}`
          : loginPath(next)}>
          {account || hasQuiz ? '작품 퀴즈 풀기' : '로그인하고 참여하기'}
        </Link>
      </div>}
  </section>;
}
