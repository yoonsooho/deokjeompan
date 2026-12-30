'use client';

import { CornerDownRight, Heart, Send, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { BoardKind } from '@cutlog/contracts';
import { addComment, deleteComment, deletePost, savePost, setLike } from './actions';

/** 자유게시판 글쓰기·수정. 실패해도 쓰던 글이 지워지지 않게 값을 직접 들고 있는다. */
export function PostForm({ id = null, title: initialTitle = '', body: initialBody = '' }: { id?: string | null; title?: string; body?: string }) {
  const [title, setTitle] = useState(initialTitle);
  const [body, setBody] = useState(initialBody);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  return <form className="post-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => setMessage((await savePost(id, form))?.message ?? ''));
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

type CommentTarget = { kind: BoardKind; id: string };

export function CommentForm({ kind, id, parentId = null, mention = '', onDone }: CommentTarget & {
  /** 답글을 달 댓글 */
  parentId?: string | null;
  mention?: string;
  onDone?: () => void;
}) {
  const [body, setBody] = useState(mention);
  const label = parentId ? '답글' : '댓글';
  const fieldId = `comment-body${parentId ? `-${parentId}` : ''}`;
  const [error, setError] = useState('');
  const [pending, startTransition] = useTransition();

  return <form className="comment-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    startTransition(async () => {
      const result = await addComment(kind, id, parentId, form);
      setError(result.status === 'error' ? result.message : '');
      if (result.status !== 'success') return;
      setBody('');
      onDone?.();
    });
  }}>
    <fieldset disabled={pending}>
      <label className="sr-only" htmlFor={fieldId}>{label}</label>
      <textarea id={fieldId} autoFocus={parentId !== null} onFocus={(event) => event.target.setSelectionRange(body.length, body.length)} name="body" required maxLength={500} rows={3} value={body} onChange={(event) => setBody(event.target.value)} placeholder={`${label}을 남겨 보세요.`} />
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
export function LikeButton({ kind, id, liked: initial, count, joinHref }: CommentTarget & { liked: boolean; count: number; joinHref: string | null }) {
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
      if (result.status === 'error') { setLiked(!next); window.alert(result.message); }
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

/** 한 번 더 확인하고 지우는 버튼 */
export function DeleteButton({ target, id }: { target: 'post' | 'comment'; id: string }) {
  const [pending, startTransition] = useTransition();
  const label = target === 'post' ? '글' : '댓글';
  return <button type="button" className="text-button" disabled={pending} aria-label={`${label} 삭제`} onClick={() => {
    if (!window.confirm(`이 ${label}을 삭제할까요?`)) return;
    startTransition(async () => {
      const result = await (target === 'post' ? deletePost(id) : deleteComment(id));
      if (result?.status === 'error') window.alert(result.message);
    });
  }}><Trash2 size={15} aria-hidden="true" /> {pending ? '삭제 중…' : '삭제'}</button>;
}
