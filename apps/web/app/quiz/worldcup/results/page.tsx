import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { CupResults } from '../../../../components/cup-results';
import { SessionHeader } from '../../../../components/session-header';
import { getViewer, getWorldcupResults } from '../../../../lib/session';
import { shareCard } from '../../../../lib/site';
import { fighterImage, fighters, strongestId } from '../../../../lib/worldcup';
import '../../../board/board.css';
import '../../../worldcups/worldcups.css';
import '../../quiz.css';

const title = '애니 최강자 월드컵 결과';

export const metadata: Metadata = { title, robots: { index: false }, ...shareCard(title, '다른 사람들은 누가 제일 세다고 했을까요?') };

export default async function StrongestResultsPage() {
  const [results, viewer] = await Promise.all([getWorldcupResults(strongestId), getViewer()]);
  if (!results || results === 'hidden') notFound();
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap calm-main board-main">
      <CupResults id={strongestId} title="애니 최강자 월드컵" playPath="/quiz/worldcup" spoiler={false} results={results} viewer={viewer}
        entries={fighters.map((fighter) => ({ ...fighter, image: fighterImage(fighter) }))} />
    </main>
  </>;
}
