'use client';

import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { CupGame } from '../../../components/cup-game';
import { CupOthers } from '../../../components/cup-others';
import { fighterImage, josa, strongestId, worldcupPath, type Fighter } from '../../../lib/worldcup';
import { ShareLetter } from '../share-letter';

type Entry = Fighter & { hasQuiz: boolean };

export function WorldcupGame({ initialEntries, friend }: { initialEntries: Entry[]; friend: Fighter | null }) {
  const entries = initialEntries.map((entry) => ({ ...entry, image: fighterImage(entry) }));
  return <CupGame initialEntries={entries} winnerTitle="내가 뽑은 최강자는"
    result={(winner, restart) => <>
      {friend && <p className="challenge-result">{friend.id === winner.id ? '친구와 생각이 같아요!' : `친구는 ${josa(friend.name, '을', '를')} 뽑았어요. 누가 맞는지 따져 볼까요?`}</p>}
      <ShareLetter button="친구에게 결과 보내기" label="친구에게 보낼 결과" path={worldcupPath(winner.id)}
        text={`내가 뽑은 애니 최강자는 ${winner.name}! 같은 생각이에요?`} />
      <CupOthers cupId={strongestId} winnerId={winner.id} entries={entries} />
      <div className="quiz-result-actions">
        <Link className="button button-ghost" href={winner.hasQuiz ? `/anime/${winner.slug}/quiz` : '/quiz'}>
          {winner.hasQuiz ? `${winner.work} 덕력 테스트 하기` : '덕력 테스트 고르러 가기'}
        </Link>
        <button type="button" className="button button-ghost" onClick={restart}><RotateCcw size={17} aria-hidden="true" /> 다시 하기</button>
        <Link className="button button-ghost" href="/worldcups">다른 월드컵 보기</Link>
      </div>
    </>} />;
}
