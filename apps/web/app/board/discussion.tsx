import { MessageCircle } from 'lucide-react';
import Link from 'next/link';
import type { BoardComment, CommentKind } from '@cutlog/contracts';
import { koreanTime } from '../../lib/date';
import { loginPath } from '../../lib/return-path';
import { userPath } from '../../lib/user-path';
import { CommentForm, DeleteButton, ReplyButton, ReportButton } from './forms';

/** 댓글과 답글, 댓글 쓰기. 게시판 글과 월드컵 결과가 함께 쓴다. */
export function Discussion({ kind, id, path, comments, count, spoiler, viewer, closed = '', placeholder, latestFirst = false }: {
  kind: CommentKind; id: string;
  /** 로그인하고 돌아올 이 화면의 주소 */
  path: string;
  comments: BoardComment[]; count: number; spoiler: boolean;
  viewer: { nickname: string } | null;
  /** 지금은 댓글을 남길 수 없으면 그 이유 */
  closed?: string;
  placeholder?: string;
  /** 쓰는 칸을 위에 두고 새 댓글부터 다섯 개만 펼친다. */
  latestFirst?: boolean;
}) {
  const renderComment = (comment: BoardComment, reply = false) => <li key={comment.id}>
    {comment.deleted ? <p className="comment-deleted">삭제된 댓글이에요.</p> : <>
      <div><Link className="user-link" href={userPath(comment.nickname)}>{comment.nickname}</Link><time dateTime={comment.createdAt}>{koreanTime(comment.createdAt)}</time>
        {comment.canDelete && <DeleteButton target="comment" id={comment.id} />}</div>
      <p>{comment.body}</p>
      {viewer && viewer.nickname !== comment.nickname && <ReportButton kind="comments" id={comment.id} />}
      {viewer && !closed && <ReplyButton kind={kind} id={id} commentId={comment.id} mention={reply ? `@${comment.nickname} ` : ''} />}
    </>}
    {comment.replies.length > 0 && <ul className="reply-list">{comment.replies.map((child) => renderComment(child, true))}</ul>}
  </li>;
  const shown = latestFirst ? comments.toReversed() : comments;
  const open = latestFirst ? 5 : shown.length;
  const list = <>
    <ul className="comment-list">{shown.slice(0, open).map((comment) => renderComment(comment))}</ul>
    {shown.length > open && <details className="comments-more"><summary>이전 댓글 더 보기</summary>
      <ul className="comment-list">{shown.slice(open).map((comment) => renderComment(comment))}</ul></details>}
  </>;
  const write = closed ? <p className="comment-gate">{closed}</p> : viewer ? <CommentForm kind={kind} id={id} placeholder={placeholder} />
    : <p className="comment-gate"><Link className="subtle-link" href={loginPath(path)}>로그인하고 댓글 남기기</Link></p>;

  return <section className="board-discussion" aria-labelledby="comments-title">
    <h2 id="comments-title"><MessageCircle size={21} aria-hidden="true" /> 댓글 {count}</h2>
    {latestFirst && write}
    {comments.length > 0 && (spoiler
      ? <details className="spoiler"><summary>댓글에도 스포일러가 있을 수 있어요. 눌러서 보기</summary>{list}</details>
      : list)}
    {!latestFirst && write}
  </section>;
}
