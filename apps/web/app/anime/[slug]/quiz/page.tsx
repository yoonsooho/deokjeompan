import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { SessionHeader } from '../../../../components/session-header';
import { getAnime, getAnimeQuiz } from '../../../../lib/api';
import { internalPath, loginPath, reviewPath } from '../../../../lib/return-path';
import { shareCard } from '../../../../lib/site';
import { getViewer, sessionAuthorization } from '../../../../lib/session';
import { QuizGame } from '../../../quiz/quiz-game';
import '../../../quiz/quiz.css';

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ next?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const anime = await getAnime((await params).slug);
  if (!anime) return {};
  const title = `${anime.title} 퀴즈`;
  const description = `${anime.title}, 얼마나 잘 알아요? 5문제를 풀고 뱃지를 받아 보세요. 가입하지 않아도 풀 수 있어요.`;
  return { title, description, alternates: { canonical: `/anime/${anime.slug}/quiz` }, ...shareCard(`${title}, 몇 개나 맞힐 수 있어요?`, description, anime.cover) };
}

export default async function AnimeQuizPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const anime = await getAnime(slug);
  if (!anime) notFound();
  const next = internalPath((await searchParams).next, reviewPath(anime.slug));
  const quizPath = `/anime/${anime.slug}/quiz?${new URLSearchParams({ next })}`;
  const viewer = await getViewer();
  const headers = viewer && await sessionAuthorization();
  const quiz = await getAnimeQuiz(anime.slug, headers);
  if (!quiz) notFound();

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <nav className="breadcrumbs" aria-label="현재 위치">
        <Link href="/quiz">작품 퀴즈</Link><span aria-hidden="true">/</span>
        <Link href={`/anime/${anime.slug}`}>{anime.title}</Link><span aria-hidden="true">/</span>
        <span aria-current="page">퀴즈</span>
      </nav>
      <header className="quiz-heading">
        <h1>{anime.title} 퀴즈</h1>
        <p>{quiz.questions.length}문제를 풀면 뱃지를 받고 이 작품과 회차의 리뷰를 작성할 수 있어요.{!viewer && ' 가입하지 않아도 풀어 볼 수 있어요.'}</p>
      </header>
      <QuizGame initialQuiz={quiz} reviewHref={next} signedIn={Boolean(viewer)} joinHref={loginPath(quizPath, true)} />
    </main>
  </>;
}
