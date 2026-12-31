'use client';

import { useState, useTransition } from 'react';
import type { QuizDraft, QuizDraftQuestion } from '@cutlog/contracts';
import { removeQuiz, saveQuiz, type AdminState } from '../../actions';
import { ask } from '../../../../components/confirm';

const empty = (): QuizDraftQuestion => ({ prompt: '', answer: '', wrong: ['', '', ''] });

export function QuizEditor({ draft }: { draft: QuizDraft }) {
  const [questions, setQuestions] = useState(() => draft.questions.length ? draft.questions : Array.from({ length: 5 }, empty));
  const [canDelete, setCanDelete] = useState(draft.canDelete);
  const [state, setState] = useState<AdminState | null>(null);
  const [pending, startTransition] = useTransition();

  function change(index: number, next: Partial<QuizDraftQuestion>) {
    setState(null);
    setQuestions(questions.map((question, at) => at === index ? { ...question, ...next } : question));
  }

  return <form onSubmit={(event) => {
    event.preventDefault();
    startTransition(async () => {
      const result = await saveQuiz(draft.slug, questions);
      setState(result);
      // 기본 작품이 아니면 저장한 뒤 없앨 수도 있다. (기본 작품은 서버가 거절한다)
      if (result.status === 'success' && (draft.prepared || !draft.questions.length)) setCanDelete(true);
    });
  }}>
    <fieldset className="quiz-editor" disabled={pending}>
      {questions.map((question, index) => <section key={index} aria-label={`${index + 1}번 문제`}>
        <label className="field">{index + 1}번 문제
          <input required maxLength={200} value={question.prompt} onChange={(event) => change(index, { prompt: event.target.value })} placeholder="예: 주인공의 직업은 무엇인가요?" />
        </label>
        <div className="quiz-editor-options">
          <label className="field answer">정답
            <input required maxLength={80} value={question.answer} onChange={(event) => change(index, { answer: event.target.value })} />
          </label>
          {question.wrong.map((wrong, at) => <label className="field" key={at}>오답 {at + 1}
            <input required maxLength={80} value={wrong} onChange={(event) => change(index, { wrong: question.wrong.map((value, position) => position === at ? event.target.value : value) })} />
          </label>)}
        </div>
      </section>)}
      <p className={`form-status ${state?.status ?? ''}`} role="status">{state?.message}</p>
      <div className="review-actions">
        <button className="button button-primary save-button" type="submit">{pending ? '저장 중…' : '퀴즈 저장하기'}</button>
        {canDelete && <button className="button button-ghost" type="button" onClick={async () => {
          if (!await ask('이 작품의 퀴즈를 없앨까요?', { body: '사람들이 이미 받은 뱃지는 남아요.', ok: '퀴즈 없애기' })) return;
          startTransition(async () => {
            const result = await removeQuiz(draft.slug);
            setState(result);
            if (result.status === 'success') { setQuestions(Array.from({ length: 5 }, empty)); setCanDelete(false); }
          });
        }}>퀴즈 없애기</button>}
      </div>
    </fieldset>
  </form>;
}
