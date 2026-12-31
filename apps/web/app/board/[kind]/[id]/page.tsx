import type { Metadata } from 'next';
import Link from 'next/link';
import { MessageCircle, PenLine } from 'lucide-react';
import { notFound } from 'next/navigation';
import type { BoardComment, BoardItem } from '@cutlog/contracts';
import { QuizBadge } from '../../../../components/quiz-badge';
import { Rating } from '../../../../components/reviews';
import { SessionHeader } from '../../../../components/session-header';
import { koreanTime } from '../../../../lib/date';
import { loginPath } from '../../../../lib/return-path';
import { userPath } from '../../../../lib/user-path';
import { shareCard } from '../../../../lib/site';
import { getBoardItem, getReviewLikers, getViewer } from '../../../../lib/session';
import { CommentForm, DeleteButton, LikeButton, ReplyButton, ReportButton } from '../../forms';
import '../../board.css';

type Props = { params: Promise<{ kind: string; id: string }> };

function heading(item: BoardItem) {
  if (item.kind === 'posts') return item.title;
  return `${item.animeTitle}${item.episode ? ` ${item.episode}화` : ''} 감상`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { kind, id } = await params;
  const detail = await getBoardItem(kind, id);
  if (!detail) return {};
  const { item } = detail;
  const title = heading(item);
  // 스포일러가 미리보기에 새지 않도록 감상 내용은 넣지 않는다.
  const description = `${item.nickname}님의 ${item.kind === 'reviews' ? `감상 · 평점 ${item.rating}점` : '글'} · 댓글 ${item.commentCount}개`;
  return { title, description, alternates: { canonical: `/board/${kind}/${id}` }, ...shareCard(title, description) };
}

export default async function BoardItemPage({ params }: Props) {
  const { kind, id } = await params;
  const [detail, viewer] = await Promise.all([getBoardItem(kind, id), getViewer()]);
  if (!detail) notFound();
  const { item, comments } = detail;
  const review = item.kind === 'reviews' ? item : null;
  const path = `/board/${item.kind}/${item.id}`;
  const likers = review && viewer && review.likeCount > 0 ? await getReviewLikers(review.id) : null;
  const time = review ? review.updatedAt : item.kind === 'posts' ? item.createdAt : '';
  const renderComment = (comment: BoardComment, reply = false) => <li key={comment.id}>
    {comment.deleted ? <p className="comment-deleted">삭제된 댓글이에요.</p> : <>
      <div><Link className="user-link" href={userPath(comment.nickname)}>{comment.nickname}</Link><time dateTime={comment.createdAt}>{koreanTime(comment.createdAt)}</time>
        {comment.canDelete && <DeleteButton target="comment" id={comment.id} />}</div>
      <p>{comment.body}</p>
      {viewer && viewer.nickname !== comment.nickname && <ReportButton kind="comments" id={comment.id} />}
      {viewer && <ReplyButton kind={item.kind} id={item.id} commentId={comment.id} mention={reply ? `@${comment.nickname} ` : ''} />}
    </>}
    {comment.replies.length > 0 && <ul className="reply-list">{comment.replies.map((child) => renderComment(child, true))}</ul>}
  </li>;
  const list = <ul className="comment-list">{comments.map((comment) => renderComment(comment))}</ul>;

  return <>
    <SessionHeader current="board" />
    <main className="wrap calm-main board-main">
      <nav className="breadcrumbs" aria-label="현재 위치">
        <Link href="/board">게시판</Link><span aria-hidden="true">/</span>
        <Link href={`/board?type=${item.kind}`}>{review ? '애니 리뷰' : '자유게시판'}</Link>
      </nav>
      <article className="board-article">
        <h1>{heading(item)}</h1>
        <div className="board-meta">
          {review?.sample ? <strong>{item.nickname}</strong> : <Link className="user-link" href={userPath(item.nickname)}>{item.nickname}</Link>}
          {review?.badge && <QuizBadge badge={review.badge} compact />}
          {review?.sample && <span>샘플</span>}
          <time dateTime={time}>{koreanTime(time)}</time>
          {item.kind === 'posts' && item.editedAt && <span>수정됨</span>}
          {review && <Rating average={review.rating} count={1} />}
        </div>
        {review?.spoiler
          ? <details className="spoiler"><summary>스포일러가 포함된 감상 보기</summary><p className="board-body">{review.comment}</p></details>
          : <p className="board-body">{review ? review.comment || '평점만 남긴 감상이에요.' : item.kind === 'posts' && item.body}</p>}
        <div className="board-tools">
          <LikeButton key={String(detail.liked)} kind={item.kind} id={item.id} liked={detail.liked} count={item.likeCount} joinHref={viewer ? null : loginPath(path)} />
          {review && <Link className="button button-ghost" href={`/anime/${review.animeSlug}${review.episode ? `/episodes/${review.episode}` : ''}`}>{review.episode ? '이 회차 보기' : '이 작품 보기'}</Link>}
          {detail.canEdit && <Link className="text-button" href={`${path}/edit`}><PenLine size={15} aria-hidden="true" /> 수정</Link>}
          {viewer && viewer.nickname !== item.nickname && <ReportButton kind={item.kind} id={item.id} />}
          {detail.canDelete && <DeleteButton target="post" id={item.id} />}
        </div>
        {review && !viewer && review.likeCount > 0 && <p className="likers"><Link className="subtle-link" href={loginPath(path)}>로그인하고 좋아요 누른 사람 보기</Link></p>}
        {likers && likers.total > 0 && <details className="likers">
          <summary>좋아요 누른 사람 보기</summary>
          <ul>{likers.nicknames.map((nickname) => <li key={nickname}><Link className="user-link" href={userPath(nickname)}>{nickname}</Link></li>)}</ul>
          {likers.total > likers.nicknames.length && <p>외 {likers.total - likers.nicknames.length}명이 더 있어요.</p>}
        </details>}
      </article>
      <section className="board-discussion" aria-labelledby="comments-title">
        <h2 id="comments-title"><MessageCircle size={21} aria-hidden="true" /> 댓글 {item.commentCount}</h2>
        {comments.length > 0 && (review?.spoiler
          ? <details className="spoiler"><summary>댓글에도 스포일러가 있을 수 있어요. 눌러서 보기</summary>{list}</details>
          : list)}
        {viewer ? <CommentForm kind={item.kind} id={item.id} />
          : <p className="comment-gate"><Link className="subtle-link" href={loginPath(path)}>로그인하고 댓글 남기기</Link></p>}
      </section>
    </main>
  </>;
}
