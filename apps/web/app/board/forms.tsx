'use client';

import { CornerDownRight, Flag, Heart, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useState, useTransition } from 'react';
import type { BoardKind, CommentKind, ReportKind, ReportReason } from '@cutlog/contracts';
import { addComment, deleteComment, deletePost, savePost, sendReport, setLike } from './actions';
import { connectionError } from '../../lib/connection-error';
import { ask, tell } from '../../components/confirm';

/** 자유게시판 글쓰기·수정. 실패해도 쓰던 글이 지워지지 않게 값을 직접 들고 있는다. */
export function PostForm({ id = null, title: initialTitle = '', body: initialBody = '' }: { id?: string | null; title?: string; body?: string }) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  return <form className="post-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => setMessage((await savePost(id, form).catch((error: unknown) => ({ message: connectionError(error) })))?.message ?? ''));
  }}>
    <fieldset disabled={pending}>
      <label className="field">제목
        <input name="title" required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="무슨 이야기를 해 볼까요?" />
      </label>
      <label className="field">내용
        <textarea name="body" required maxLength={5000} rows={12} value={body} onChange={(event) => setBody(event.target.value)} placeholder="애니 추천, 질문, 잡담 모두 좋아요. 스포일러는 제목에 표시해 주세요." />
      </label>
      <div className="form-bottom"><span className="character-count">{body.length}/5000</span></div>
      <div className="review-actions">
        <button className="button button-primary save-button" type="submit">{pending ? '저장 중…' : id ? '수정하기' : '글 올리기'}</button>
        <Link className="button button-ghost" href={id ? `/board/posts/${id}` : '/board'}>취소</Link>
      </div>
    </fieldset>
    <p className="form-status error" role="status">{message}</p>
  </form>;
}

/** 댓글을 쓰거나 지운 뒤 할 일. 댓글을 화면이 직접 불러와 들고 있을 때만 쓴다. */
export const CommentsChanged = createContext<() => void>(() => {});

type CommentTarget = { kind: CommentKind; id: string };

export function CommentForm({ kind, id, parentId = null, mention = '', placeholder, onDone }: CommentTarget & {
  /** 답글을 달 댓글 */
  parentId?: string | null;
  mention?: string;
  placeholder?: string;
  onDone?: () => void;
}) {
  const [body, setBody] = useState(mention);
  const changed = useContext(CommentsChanged);
  const label = parentId ? '답글' : '댓글';
  const fieldId = `comment-body${parentId ? `-${parentId}` : ''}`;
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return <form className="comment-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await addComment(kind, id, parentId, form).catch(() => ({ status: 'error' as const, message: '서버에 연결할 수 없어요. 쓰던 글은 그대로 있으니 잠시 후 다시 남겨 주세요.' }));
      setError(result.status === 'error' ? result.message : '');
      if (result.status !== 'success') return;
      setBody('');
      changed();
      onDone?.();
    });
  }}>
    <fieldset disabled={pending}>
      <label className="sr-only" htmlFor={fieldId}>{label}</label>
      <textarea id={fieldId} autoFocus={parentId !== null} onFocus={(event) => event.target.setSelectionRange(body.length, body.length)} name="body" required maxLength={500} rows={3} value={body} onChange={(event) => setBody(event.target.value)} placeholder={placeholder ?? `${label}을 남겨 보세요.`} />
      <div><span className="character-count">{body.length}/500</span>
        <span className="comment-buttons">
          {onDone && <button className="button button-ghost" type="button" onClick={onDone}>취소</button>}
          <button className="button button-primary" type="submit"><Send size={16} aria-hidden="true" /> {pending ? '남기는 중…' : `${label} 남기기`}</button>
        </span></div>
    </fieldset>
    <p className="form-status error" role="status">{error}</p>
  </form>;
}

/** 좋아요. 누르자마자 바뀌고, 실패하면 되돌린다. 로그인하지 않았으면 로그인 화면으로 간다. */
export function LikeButton({ kind, id, liked: initial, count, joinHref }: { kind: BoardKind; id: string; liked: boolean; count: number; joinHref: string | null }) {
  const [liked, setLiked] = useState(initial);
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  const shown = count - Number(initial) + Number(liked);
  return <button type="button" className="like-button" aria-pressed={liked} disabled={pending} onClick={() => {
    if (joinHref) return router.push(joinHref);
    const next = !liked;
    setLiked(next);
    startTransition(async () => {
      const result = await setLike(kind, id, next);
      if (result.status === 'error') { setLiked(!next); void tell(result.message); }
    });
  }}><Heart key={String(liked)} size={19} aria-hidden="true" /> 좋아요 {shown}</button>;
}

/** 답글 버튼. 누르면 그 자리에 입력칸이 열린다. */
export function ReplyButton({ kind, id, commentId, mention = '' }: CommentTarget & { commentId: string; mention?: string }) {
  const [open, setOpen] = useState(false);
  if (open) return <CommentForm kind={kind} id={id} parentId={commentId} mention={mention} onDone={() => setOpen(false)} />;
  return <button type="button" className="text-button reply-button" data-mention={mention} onClick={() => setOpen(true)}>
    <CornerDownRight size={15} aria-hidden="true" /> 답글
  </button>;
}

const reportReasons: ReportReason[] = ['욕설·비방', '스포일러', '광고·도배', '음란·불쾌한 내용', '기타'];

/** 신고. 누르면 이유를 고르는 칸이 열린다. */
export function ReportButton({ kind, id }: { kind: ReportKind; id: string }) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();
  if (done) return <span className="report-done" role="status">{message}</span>;
  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}><Flag size={15} aria-hidden="true" /> 신고</button>;
  return <form className="report-form" onSubmit={(event) => {
    event.preventDefault();
    const reason = String(new FormData(event.currentTarget).get('reason'));
    startTransition(async () => {
      const result = await sendReport(kind, id, reason);
      setMessage(result.message);
      setDone(result.status === 'success');
    });
  }}>
    <select name="reason" aria-label="신고 이유" autoFocus>{reportReasons.map((reason) => <option key={reason}>{reason}</option>)}</select>
    <button type="submit" className="text-button" disabled={pending}>{pending ? '보내는 중…' : '신고하기'}</button>
    <button type="button" className="text-button" onClick={() => setOpen(false)}>취소</button>
    {message && <span className="report-done" role="alert">{message}</span>}
  </form>;
}

/** 한 번 더 확인하고 지우는 버튼 */
export function DeleteButton({ target, id }: { target: 'post' | 'comment'; id: string }) {
  const [pending, startTransition] = useTransition();
  const label = target === 'post' ? '글' : '댓글';
  const changed = useContext(CommentsChanged);
  return <button type="button" className="text-button" disabled={pending} aria-label={`${label} 삭제`} onClick={async () => {
    if (!await ask(`이 ${label}을 삭제할까요?`, { ok: '삭제하기' })) return;
    startTransition(async () => {
      const result = await (target === 'post' ? deletePost(id) : deleteComment(id)).catch((error: unknown) => ({ status: 'error' as const, message: connectionError(error) }));
      if (result?.status === 'error') void tell(result.message);
      else changed();
    });
  }}><Trash2 size={15} aria-hidden="true" /> {pending ? '삭제 중…' : '삭제'}</button>;
}
