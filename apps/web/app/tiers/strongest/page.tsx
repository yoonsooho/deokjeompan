import type { Metadata } from 'next';
import { SessionHeader } from '../../../components/session-header';
import { TierBoard } from '../../../components/tier-board';
import { shareCard } from '../../../lib/site';
import { readTierLink, tierPath } from '../../../lib/tier';
import { fighterImage, fighters, strongestId } from '../../../lib/worldcup';
import '../../quiz/quiz.css';
import '../../worldcups/worldcups.css';
import '../tiers.css';

const title = '애니 최강자 티어표';
const description = '애니 캐릭터 16명을 센 순서대로 줄에 넣고 친구와 비교해 보세요. 가입하지 않아도 할 수 있어요.';

export const metadata: Metadata = { title, description, alternates: { canonical: tierPath(strongestId) }, ...shareCard(title, description) };

export default async function StrongestTierPage({ searchParams }: { searchParams: Promise<{ tier?: string | string[]; row?: string | string[] }> }) {
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main tier-main">
      <TierBoard id={strongestId} title={title} maker="덕점판이 만들었어요" spoiler={false}
        entries={fighters.map((fighter) => ({ id: fighter.id, name: fighter.name, image: fighterImage(fighter) }))}
        friend={readTierLink(await searchParams, fighters.map(({ id }) => id))} />
    </main>
  </>;
}
