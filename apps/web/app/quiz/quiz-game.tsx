'use client';

import { Check, RotateCcw, Share2, Star } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { AnimeQuiz, QuizResult } from '@cutlog/contracts';
import { Duck } from '../../components/duck';
import { QuizBadge } from '../../components/quiz-badge';
import { challengePath, challengeResult } from '../../lib/challenge';
import { startQuizRound, submitQuiz } from './actions';

// 가입하지 않고 푼 답. 가입하고 돌아오면 다시 풀지 않아도 뱃지가 저장된다.
const pendingKey = 'deokjeompan-guest-quiz';

interface GuestAnswers {
  slug: string;
  quizVersion: string;
  choices: Record<string, string>;
}

function takeGuestAnswers(slug: string): GuestAnswers | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(pendingKey) ?? 'null') as GuestAnswers | null;
    if (saved?.slug !== slug) return null;
    sessionStorage.removeItem(pendingKey);
    return saved;
  } catch {
    return null;
  }
}

export function QuizGame({ initialQuiz, friendScore, reviewHref, signedIn, joinHref }: {
  initialQuiz: AnimeQuiz;
  /** 도전 링크로 들어왔으면 친구가 맞힌 수 */
  friendScore: number | null;
  reviewHref: string;
  signedIn: boolean;
  joinHref: string;
}) {
  const [quiz, setQuiz] = useState(initialQuiz);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  const title = useRef<HTMLHeadingElement>(null);
  const question = quiz.questions[index];
  const last = index === quiz.questions.length - 1;

  useEffect(() => {
    if (index > 0 || result || quiz !== initialQuiz) title.current?.focus();
  }, [index, result, quiz, initialQuiz]);

  // 가입하고 돌아왔으면 아까 푼 답을 바로 제출한다.
  const slug = initialQuiz.anime.slug;
  useEffect(() => {
    const saved = signedIn ? takeGuestAnswers(slug) : null;
    if (!saved) return;
    startTransition(async () => {
      const response = await submitQuiz(slug, saved.quizVersion, Object.entries(saved.choices).map(([questionId, optionId]) => ({ questionId, optionId })));
      // 그 사이 문제가 바뀌었으면 조용히 새로 풀게 둔다.
      if (response.data) setResult(response.data);
    });
  }, [signedIn, slug]);

  function rememberAnswers() {
    try {
      sessionStorage.setItem(pendingKey, JSON.stringify({ slug, quizVersion: quiz.quizVersion, choices } satisfies GuestAnswers));
    } catch {
      // 저장하지 못하면 가입한 뒤 다시 풀면 된다.
    }
  }

  async function share(score: number, total: number) {
    const text = `${quiz.anime.title} 덕력 테스트 ${total}문제 중 ${score}개 맞혔어요! 나보다 잘할 수 있어요?`;
    const url = window.location.origin + challengePath(slug, score);
    try {
      if (navigator.share) {
        await navigator.share({ text, url });
        return;
      }
      await navigator.clipboard.writeText(`${text}\n${url}`);
      setMessage('링크를 복사했어요. 친구에게 붙여 넣어 보세요!');
    } catch (error) {
      // 공유 창을 그냥 닫은 것은 실패가 아니다.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(`이 주소를 친구에게 보내 주세요: ${url}`);
    }
  }

  function next() {
    if (!choices[question.id]) return;
    if (!last) {
      setIndex(index + 1);
      return;
    }
    setMessage('');
    startTransition(async () => {
      const response = await submitQuiz(quiz.anime.slug, quiz.quizVersion, quiz.questions.map(({ id }) => ({
        questionId: id,
        optionId: choices[id],
      })));
      if (response.error) setMessage(response.error);
      else if (response.data) setResult(response.data);
    });
  }

  function replay() {
    setMessage('');
    startTransition(async () => {
      const response = await startQuizRound(quiz.anime.slug);
      if (response.error) setMessage(response.error);
      else if (response.data) {
        setChoices({});
        setIndex(0);
        setResult(null);
        setQuiz(response.data);
      }
    });
  }

  if (result) {
    const { badge, bestBadge } = result;
    const improved = badge.score * bestBadge.total >= bestBadge.score * badge.total;

    return <section className="quiz-card quiz-result" aria-labelledby="quiz-result-title">
      {badge.score / badge.total >= 0.6 && <div className="confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, piece) => <i key={piece} style={{ left: `${(piece * 37) % 100}%`, animationDelay: `${(piece % 9) * 0.12}s` }} />)}
      </div>}
      <Duck mood={badge.score > 0 ? 'happy' : 'oops'} />
      <h2 ref={title} tabIndex={-1} id="quiz-result-title">{badge.score === badge.total ? '퍼펙트 클리어!' : badge.score > 0 ? '스테이지 클리어!' : '다음엔 맞힐 수 있어요!'}</h2>
      <div className="result-stars" aria-hidden="true">
        {Array.from({ length: badge.total }, (_, star) => <Star key={star} size={44} className={star < badge.score ? 'lit' : ''} style={{ animationDelay: `${0.25 + star * 0.16}s` }} />)}
      </div>
      <p className="quiz-result-score">{badge.score}<span> / {badge.total}</span></p>
      <p>{badge.total}문제 중 {badge.score}개를 맞혔어요.</p>
      {friendScore !== null && <p className="challenge-result">{challengeResult(badge.score, friendScore)}</p>}
      <div className="quiz-result-badge">
        <span>{!result.saved ? '받을 수 있는 뱃지' : improved ? '내 뱃지에 저장됨' : '내 최고 뱃지'}</span><QuizBadge badge={bestBadge} />
      </div>
      {!result.saved && <p className="quiz-join">10초면 가입할 수 있어요. 다시 풀지 않아도 이 뱃지가 저장되고 리뷰를 쓸 수 있어요.</p>}
      <div className="quiz-result-actions">
        <button type="button" className="button button-primary" onClick={() => share(badge.score, badge.total)}>
          <Share2 size={17} aria-hidden="true" /> 친구에게 도전장 보내기
        </button>
        {result.saved
          ? <Link className="button button-ghost" href={reviewHref}>리뷰 쓰러 가기</Link>
          : <Link className="button button-ghost" href={joinHref} onClick={rememberAnswers}>가입하고 뱃지 받기</Link>}
        <Link className="button button-ghost" href="/quiz">다른 작품 도전하기</Link>
        <button type="button" className="button button-ghost" onClick={replay} disabled={pending}>
          <RotateCcw size={17} aria-hidden="true" /> {pending ? '문제 준비 중…' : '다시 도전하기'}
        </button>
      </div>
      <p className="quiz-notice" role="status">{message}</p>
      <details className="quiz-answer-key">
        <summary>문제별 정답 보기</summary>
        <ol>{quiz.questions.map((item) => {
          const feedback = result.feedback.find((entry) => entry.questionId === item.id);
          const picked = item.options.find((option) => option.id === feedback?.optionId);
          const correct = item.options.find((option) => option.id === feedback?.correctOptionId);
          return <li key={item.id}>
            <strong>{item.prompt}</strong>
            <p>{picked?.id === correct?.id ? '정답' : `내 답: ${picked?.label} · 정답`} {correct?.label}</p>
          </li>;
        })}</ol>
      </details>
    </section>;
  }

  return <section className="quiz-card" aria-labelledby="quiz-question-title">
    <div className="quiz-progress">
      <div><strong>문제 {index + 1} / {quiz.questions.length}</strong>
        {quiz.bestBadge && <QuizBadge badge={quiz.bestBadge} compact />}
      </div>
      <div className="quiz-track">
        <progress aria-label="퀴즈 진행" value={index + 1} max={quiz.questions.length} />
        <span className="quiz-runner" style={{ left: `${((index + 1) / quiz.questions.length) * 100}%` }} aria-hidden="true"><Duck /></span>
      </div>
    </div>
    <div className="quiz-interaction" key={question.id}>
      <h2 ref={title} tabIndex={-1} id="quiz-question-title">{question.prompt}</h2>
      <div className="quiz-options">
        {question.options.map((option, optionIndex) => {
          const selected = choices[question.id] === option.id;
          return <button key={option.id} type="button" className="quiz-option" aria-pressed={selected}
            onClick={() => setChoices((current) => ({ ...current, [question.id]: option.id }))} disabled={pending}>
            <span className="quiz-option-letter" aria-hidden="true">{String.fromCharCode(65 + optionIndex)}</span>
            <span>{option.label}</span>
            {selected && <Check className="quiz-option-icon" size={19} aria-hidden="true" />}
          </button>;
        })}
      </div>
      <div className="quiz-navigation">
        {index > 0 && <button className="button button-ghost" type="button" onClick={() => setIndex(index - 1)} disabled={pending}>이전 문제</button>}
        <button className="button button-primary" type="button" onClick={next} disabled={pending || !choices[question.id]}>
          {pending ? '채점 중…' : last ? '결과 보기' : '다음 문제'}
        </button>
      </div>
      <p className="quiz-error" role="status">{message}</p>
    </div>
  </section>;
}
