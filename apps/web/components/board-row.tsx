import Link from 'next/link';
import { Heart, MessageCircle } from 'lucide-react';
import type { BoardItem } from '@cutlog/contracts';
import { koreanTime } from '../lib/date';
import { QuizBadge } from './quiz-badge';
import { Rating } from './reviews';

/** 게시판과 내 활동에 나오는 리뷰·글 한 줄 */
export function BoardRow({ item }: { item: BoardItem }) {
  const review = item.kind === 'reviews';
  return <li><Link className="board-row" href={`/board/${item.kind}/${item.id}`}>
    <span className="board-row-top">
      <span className={`board-tag ${item.kind}`}>{review ? '애니 리뷰' : '자유'}</span>
      {review && <Rating average={item.rating} count={1} />}
    </span>
    <h2>{review ? `${item.animeTitle}${item.episode ? ` ${item.episode}화` : ' 전체 감상'}` : item.title}</h2>
    <p className="board-excerpt">{review ? item.spoiler ? '스포일러가 포함된 감상이에요. 눌러서 확인해 보세요.' : item.comment || '평점만 남긴 감상이에요.' : item.body}</p>
    <span className="board-meta">
      <strong>{item.nickname}</strong>
      {review && item.badge && <QuizBadge badge={item.badge} compact />}
      {review && item.sample && <span>샘플</span>}
      <time dateTime={review ? item.updatedAt : item.createdAt}>{koreanTime(review ? item.updatedAt : item.createdAt)}</time>
      <span className="board-comments"><MessageCircle size={16} aria-hidden="true" /> 댓글 {item.commentCount} <Heart size={16} aria-hidden="true" /> <span className="sr-only">좋아요</span>{item.likeCount}</span>
    </span>
  </Link></li>;
}
