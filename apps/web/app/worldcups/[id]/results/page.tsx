import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CupResults } from '../../../../components/cup-results';
import { SessionHeader } from '../../../../components/session-header';
import { getViewer, getWorldcup, getWorldcupResults } from '../../../../lib/session';
import { shareCard } from '../../../../lib/site';
import { photoPath, userCupPath } from '../../../../lib/worldcup';
import { HiddenCup } from '../hidden-cup';
import '../../../board/board.css';
import '../../../quiz/quiz.css';
import '../../worldcups.css';

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const cup = await getWorldcup((await params).id);
  // 순위와 후보 이름은 스포일러일 수 있어 미리보기에 넣지 않는다.
  const title = !cup || cup === 'hidden' || cup.hidden ? '월드컵 결과' : `${cup.title} 결과`;
  return { title, robots: { index: false }, ...shareCard(title, '다른 사람들은 무엇을 1등으로 뽑았을까요?') };
}

export default async function WorldcupResultsPage({ params }: Props) {
  const { id } = await params;
  const [cup, results, viewer] = await Promise.all([getWorldcup(id), getWorldcupResults(id), getViewer()]);
  if (!cup || !results) notFound();
  if (cup === 'hidden' || results === 'hidden') return <HiddenCup />;
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main board-main">
      <CupResults id={cup.id} title={cup.title} playPath={userCupPath(cup.id)} spoiler={cup.spoiler} hidden={cup.hidden} results={results} viewer={viewer}
        entries={cup.candidates.map(({ id, name, photoId }) => ({ id, name, image: photoPath(photoId) }))} />
    </main>
  </>;
}
