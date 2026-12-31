import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SessionHeader } from '../../../../components/session-header';
import { TierBoard } from '../../../../components/tier-board';
import { getWorldcup } from '../../../../lib/session';
import { shareCard } from '../../../../lib/site';
import { readTierLink, tierPath } from '../../../../lib/tier';
import { photoPath, userCupPath } from '../../../../lib/worldcup';
import { HiddenCup } from '../hidden-cup';
import '../../../quiz/quiz.css';
import '../../worldcups.css';
import '../../tier.css';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tier?: string | string[]; row?: string | string[] }> };

const description = '하나씩 줄에 넣어 나만의 티어표를 만들고 친구와 비교해 보세요. 가입하지 않아도 할 수 있어요.';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cup = await getWorldcup((await params).id);
  // 가려진 월드컵의 주제, 친구가 적은 줄 이름, 후보 이름은 미리보기에 넣지 않는다.
  if (!cup || cup === 'hidden' || cup.hidden) return { title: '티어표', robots: { index: false }, ...shareCard('티어표 | 덕점판', description) };
  const title = `${cup.title} 티어표`;
  return { title, description, alternates: { canonical: tierPath(cup.id) }, ...shareCard(title, description) };
}

export default async function WorldcupTierPage({ params, searchParams }: Props) {
  const [cup, query] = await Promise.all([params.then(({ id }) => getWorldcup(id)), searchParams]);
  if (!cup) notFound();
  if (cup === 'hidden') return <HiddenCup />;
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main tier-main">
      <TierBoard cupId={cup.id} title={cup.title} playPath={userCupPath(cup.id)} spoiler={cup.spoiler} hidden={cup.hidden}
        entries={cup.candidates.map(({ id, name, photoId }) => ({ id, name, image: photoPath(photoId) }))}
        friend={readTierLink(query, cup.candidates.map(({ id }) => id))} />
    </main>
  </>;
}
