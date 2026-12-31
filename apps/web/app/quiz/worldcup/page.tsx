import type { Metadata } from 'next';
import { Duck } from '../../../components/duck';
import { SessionHeader } from '../../../components/session-header';
import { getAnimeList } from '../../../lib/api';
import { shareCard } from '../../../lib/site';
import { fighters, josa, pickedFighter, shuffle } from '../../../lib/worldcup';
import { QuizTabs } from '../quiz-tabs';
import { WorldcupGame } from './worldcup-game';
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
  const works = await getAnimeList({ q: '', genre: '', sort: '' }) ?? [];
  const entries = fighters.map((fighter) => {
    const anime = works.find(({ slug }) => slug === fighter.slug);
    return { ...fighter, cover: anime?.cover ?? null, hasQuiz: anime?.hasQuiz ?? false };
  });

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading cup-heading"><h1>누가 더 세요?</h1></header>
      <QuizTabs current="/quiz/worldcup" />
      {friend && <p className="challenge"><Duck /><span>친구는 <strong>{josa(friend.name, '이', '가')}</strong> 제일 세대요. 같은 생각이에요?</span></p>}
      <WorldcupGame initialEntries={shuffle(entries)} friend={friend} />
    </main>
  </>;
}
