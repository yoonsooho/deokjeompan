import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { SessionHeader } from '../../components/session-header';
import { QuizBadge } from '../../components/quiz-badge';
import { getAnimeList } from '../../lib/api';
import { shareCard } from '../../lib/site';
import { getMyBadges } from '../../lib/session';
import './quiz.css';

export const metadata: Metadata = {
  title: '덕력 테스트',
  description: '본 애니를 골라 5문제에 도전하고 친구와 점수를 겨뤄 보세요. 가입하지 않아도 풀 수 있어요.',
  alternates: { canonical: '/quiz' },
  ...shareCard('덕력 테스트 | 덕점판', '그 애니, 진짜 봤어요? 5문제로 확인해 보세요.'),
};

export default async function QuizIndex() {
  const [works, badges] = await Promise.all([
    getAnimeList({ q: '', genre: '', sort: '' }),
    getMyBadges(),
  ]);

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading">
        <h1>덕력 테스트</h1>
        <p>본 애니를 골라 5문제에 도전해 보세요. 가입하지 않아도 풀 수 있어요.</p>
      </header>
      <nav className="tabs" aria-label="덕력 테스트"><Link href="/quiz" aria-current="page">작품 고르기</Link><Link href="/quiz/ranking">덕력 랭킹</Link></nav>
      <div className="quiz-library">
        {works?.filter((anime) => anime.hasQuiz).map((anime) => {
          const badge = badges.find((item) => item.animeSlug === anime.slug);
          return <Link key={anime.slug} href={`/anime/${anime.slug}/quiz`} className="quiz-library-item">
            <div className="quiz-library-cover"><Image src={anime.cover} alt="" fill sizes="74px" /></div>
            <div><h2>{anime.title}</h2>{badge ? <QuizBadge badge={badge} compact /> : <p>도전하기</p>}</div>
          </Link>;
        })}
      </div>
    </main>
  </>;
}
