import type { Metadata } from 'next';
import Link from 'next/link';
import { Rows3 } from 'lucide-react';
import { Duck } from '../../../components/duck';
import { SessionHeader } from '../../../components/session-header';
import { getAnimeList } from '../../../lib/api';
import { getViewer, getWorldcupResults } from '../../../lib/session';
import { shareCard } from '../../../lib/site';
import { tierPath } from '../../../lib/tier';
import { cupResultsPath, fighters, josa, pickedFighter, shuffle, strongestId } from '../../../lib/worldcup';
import { QuizTabs } from '../quiz-tabs';
import { WorldcupGame } from './worldcup-game';
import '../../worldcups/worldcups.css';
import '../quiz.css';

type Props = { searchParams: Promise<{ pick?: string | string[] }> };

const title = '애니 최강자 월드컵';
const description = '애니 캐릭터 16명 중 누가 제일 셀까요? 둘 중 더 센 쪽을 골라 최강자를 뽑고 친구와 비교해 보세요.';

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const friend = pickedFighter((await searchParams).pick);
  return {
    title, description, alternates: { canonical: '/quiz/worldcup' },
    ...shareCard(friend ? `친구가 뽑은 최강자는 ${friend.name}! 당신은요?` : `${title}, 누가 제일 셀까요?`, description),
  };
}

export default async function WorldcupPage({ searchParams }: Props) {
  const friend = pickedFighter((await searchParams).pick);
  const [list, results, viewer] = await Promise.all([getAnimeList({ q: '', genre: '', sort: '' }), getWorldcupResults(strongestId), getViewer()]);
  const works = list ?? [];
  // 처음 온 사람에게는 남들의 결과를 먼저 권하지 않는다.
  const seen = (viewer && viewer.openReports !== null) || (results && results !== 'hidden' && results.myPick);
  const entries = fighters.map((fighter) => ({ ...fighter, hasQuiz: works.some(({ slug, hasQuiz }) => slug === fighter.slug && hasQuiz) }));

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading cup-heading"><h1>누가 더 세요?</h1></header>
      <QuizTabs current="/worldcups" />
      {friend && <p className="challenge"><Duck /><span>친구는 <strong>{josa(friend.name, '이', '가')}</strong> 제일 세대요. 같은 생각이에요?</span></p>}
      {seen && <p className="cup-seen"><Link className="subtle-link" href={cupResultsPath(strongestId)}>결과와 댓글 보기</Link></p>}
      <WorldcupGame initialEntries={shuffle(entries)} friend={friend} />
      <p className="cup-tier-link"><Link className="button button-ghost" href={tierPath(strongestId)}><Rows3 size={18} aria-hidden="true" /> 티어표 만들기</Link></p>
    </main>
  </>;
}
