import type { Metadata } from 'next';
import Link from 'next/link';
import { Duck } from '../../../components/duck';
import { SessionHeader } from '../../../components/session-header';
import { rankTitle } from '../../../lib/rank-title';
import { getRanking } from '../../../lib/session';
import { userPath } from '../../../lib/user-path';
import { shareCard } from '../../../lib/site';
import '../quiz.css';

const title = '덕력 랭킹';
const description = '애니 퀴즈로 모은 덕력 점수 순위예요. 몇 위까지 올라갈 수 있을까요?';

export const metadata: Metadata = { title, description, alternates: { canonical: '/quiz/ranking' }, ...shareCard(`${title} | 덕점판`, description) };

export default async function RankingPage() {
  const { entries, me } = await getRanking();
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading"><h1>덕력 랭킹</h1><p>{description}</p></header>
      <nav className="tabs" aria-label="퀴즈"><Link href="/quiz">퀴즈 풀기</Link><Link href="/quiz/ranking" aria-current="page">덕력 랭킹</Link></nav>
      {me && <p className="ranking-me">{me.nickname}님은 {me.rank}위, 덕력 {me.score}점이에요. 칭호는 “{rankTitle(me.score)}”!</p>}
      {entries.length ? <ol className="ranking">{entries.map((entry) => <li key={entry.rank} className={[entry.rank <= 3 && `top-${entry.rank}`, entry.mine && 'mine'].filter(Boolean).join(' ')}>
        <span className="place">{entry.rank}<span className="sr-only">위</span></span>
        <span><Link href={userPath(entry.nickname)}><strong>{entry.nickname}</strong></Link><small>{rankTitle(entry.score)} · 골드 {entry.golds}개 · 퀴즈 {entry.quizzes}개</small></span>
        <span className="score">{entry.score}점</span>
      </li>)}</ol> : <div className="empty-state"><Duck /><p>아직 아무도 없어요. 지금 퀴즈를 풀면 1위예요!</p>
        <Link className="button button-primary" href="/quiz">퀴즈 풀러 가기</Link></div>}
      <p className="ranking-rule">맞힌 문제 하나에 10점, 5문제를 모두 맞히면 30점을 더 받아요. 작품마다 가장 잘한 기록만 세요.</p>
    </main>
  </>;
}
