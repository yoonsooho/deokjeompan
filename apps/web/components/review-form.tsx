'use client';

import { startTransition, useActionState, useState } from 'react';
import { PenLine, Trash2 } from 'lucide-react';
import type { AnimeBadge, Review } from '@cutlog/contracts';
import { QuizBadge } from './quiz-badge';
import { saveReview, type ReviewState } from '../app/actions';
import { ask } from './confirm';

// 평점을 고르면 점수 아래에 뜨는 한마디
const reactions = ['힘들었어요…', '아쉬워요', '음, 글쎄요', '조금 아쉬워요', '무난해요', '볼만해요', '재밌어요!', '추천해요!', '명작이에요!', '인생작이에요!!'];

const initialState: ReviewState = { status: 'idle', message: '' };

export function ReviewForm({ slug, episode, nickname, badge, existing }: {
  slug: string;
  episode: number | null;
  nickname: string;
  badge: AnimeBadge | null;
  /** 이미 남긴 리뷰가 있으면 폼에 미리 채워서 수정할 수 있게 한다. */
  existing: Review | null;
}) {
  const [rating, setRating] = useState<number | null>(existing?.rating ?? null);
  const [comment, setComment] = useState(existing?.comment ?? '');
  const [spoiler, setSpoiler] = useState(existing?.spoiler ?? false);
  const [editing, setEditing] = useState(Boolean(existing));
  // 리뷰에는 처음 쓴 그때의 뱃지가 남는다. 수정 중에는 그 뱃지를 보여준다.
  const shownBadge = editing && existing ? existing.badge : badge;

  // 저장하면 "수정" 상태가 되고, 삭제하면 빈 폼으로 돌아간다.
  const [state, action, pending] = useActionState(async (previous: ReviewState, form: FormData) => {
    const next = await saveReview(slug, episode, previous, form);
    if (next.status === 'success') {
      if (next.deleted) {
        setRating(null);
        setComment('');
        setSpoiler(false);
        setEditing(false);
      } else {
        setEditing(true);
      }
    }
    return next;
  }, initialState);

  // form의 action 속성으로 제출하면 React가 제출 후 폼을 초기화해서 선택한 평점이 풀린다.
  // 그래서 onSubmit에서 직접 액션을 부른다. (submitter를 넘겨야 눌린 버튼의 intent 값이 들어간다)
  return <form className="review-form" onSubmit={(event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget, (event.nativeEvent as SubmitEvent).submitter);
    startTransition(() => action(form));
  }}>
    <div className="form-heading"><PenLine size={20} aria-hidden="true" /><h2 id="review-title">{editing ? '내 평점과 감상 수정하기' : '평점과 감상 남기기'}</h2></div>
    <div className="review-author"><strong>{nickname}</strong>{shownBadge && <QuizBadge badge={shownBadge} compact />}</div>
    <p className="form-help">{editing ? '내용을 고친 뒤 수정하기를 누르면 바로 반영돼요.' : '저장한 뒤에도 언제든 다시 고칠 수 있어요.'}</p>
    <fieldset disabled={pending}>
      <legend>평점</legend>
      <div className="score-choices">
        {Array.from({ length: 10 }, (_, index) => {
          const number = index + 1;
          return <label key={number} className="score-choice">
            <input className="sr-only" type="radio" name="rating" value={number} checked={rating === number} onChange={() => setRating(number)} required />
            <span>{number}<span className="sr-only">점</span></span>
          </label>;
        })}
      </div>
      <p className="score-reaction" aria-live="polite">{rating !== null && <span key={rating}>{reactions[rating - 1]}</span>}</p>
      <label className="field">감상 <span className="optional">(선택)</span><textarea name="comment" maxLength={500} rows={4} placeholder="기억에 남은 장면이나 감정을 적어 보세요." value={comment} onChange={(event) => setComment(event.target.value)} /></label>
      <div className="form-bottom">
        <label className="checkbox"><input name="spoiler" type="checkbox" checked={spoiler} onChange={(event) => setSpoiler(event.target.checked)} /> 스포일러 포함</label>
        <span className="character-count">{comment.length}/500</span>
      </div>
      <div className="review-actions">
        <button className="button button-primary save-button" type="submit" name="intent" value="save">
          {pending ? '저장 중…' : editing ? '수정하기' : '저장하기'}
        </button>
        {editing && <button
          className="button button-ghost delete-button"
          type="submit"
          name="intent"
          value="delete"
          formNoValidate
          onClick={async (event) => {
            event.preventDefault();
            const button = event.currentTarget;
            if (await ask('이 리뷰를 삭제할까요?', { ok: '삭제하기' })) button.form?.requestSubmit(button);
          }}
        >
          <Trash2 size={16} aria-hidden="true" /> 삭제
        </button>}
      </div>
    </fieldset>
    <p aria-live="polite" className={`form-status ${state.status}`}>{state.message}</p>
  </form>;
}
