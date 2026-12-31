import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Duck } from '../../../../components/duck';
import { SessionHeader } from '../../../../components/session-header';
import { getAnime, getAnimeQuiz } from '../../../../lib/api';
import { challengeScore } from '../../../../lib/challenge';
import { internalPath, loginPath, reviewPath } from '../../../../lib/return-path';
import { shareCard } from '../../../../lib/site';
import { getViewer, sessionAuthorization } from '../../../../lib/session';
import { QuizGame } from '../../../quiz/quiz-game';
import '../../../quiz/quiz.css';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ next?: string | string[]; score?: string | string[] }>;
};

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const anime = await getAnime((await params).slug);
  if (!anime) return {};
  const friend = challengeScore((await searchParams).score);
  const title = `${anime.title} 덕력 테스트`;
  const description = `${anime.title}, 진짜 봤어요? 5문제로 확인해 보세요. 가입하지 않아도 풀 수 있어요.`;
  const invite = friend === null ? `${title}, 몇 개나 맞힐 수 있어요?` : `친구는 5문제 중 ${friend}개 맞혔어요. 이길 수 있어요?`;
  return { title, description, alternates: { canonical: `/anime/${anime.slug}/quiz` }, ...shareCard(invite, friend === null ? description : `${title} · 가입 없이 바로 풀 수 있어요.`, anime.cover) };
}

export default async function AnimeQuizPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const anime = await getAnime(slug);
  if (!anime) notFound();
  const search = await searchParams;
  const next = internalPath(search.next, reviewPath(anime.slug));
  const friend = challengeScore(search.score);
  const quizPath = `/anime/${anime.slug}/quiz?${new URLSearchParams({ next, ...(friend !== null && { score: String(friend) }) })}`;
  const viewer = await getViewer();
  const headers = viewer && await sessionAuthorization();
  const quiz = await getAnimeQuiz(anime.slug, headers);
  if (!quiz) notFound();

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <nav className="breadcrumbs" aria-label="현재 위치">
        <Link href="/quiz">덕력 테스트</Link><span aria-hidden="true">/</span>
        <Link href={`/anime/${anime.slug}`}>{anime.title}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">테스트</span>
      </nav>
      <header className="quiz-heading">
        <h1>{anime.title} 덕력 테스트</h1>
        <p>진짜 봤는지 {quiz.questions.length}문제로 확인해 봐요.{viewer ? ' 풀면 뱃지를 받고 리뷰를 쓸 수 있어요.' : ' 가입하지 않아도 풀 수 있어요.'}</p>
      </header>
      {friend !== null && <p className="challenge"><Duck /><span>친구는 {quiz.questions.length}문제 중 <strong>{friend}개</strong> 맞혔어요. 이길 수 있어요?</span></p>}
      <QuizGame initialQuiz={quiz} friendScore={friend} reviewHref={next} signedIn={Boolean(viewer)} joinHref={loginPath(quizPath, true)} />
    </main>
  </>;
}
