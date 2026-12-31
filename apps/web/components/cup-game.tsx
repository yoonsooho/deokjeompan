'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { byeNote, choose, currentMatch, matchLabel, shuffle, startCup } from '../lib/worldcup';
import { CupOthers } from './cup-others';
import { CupPicture } from './cup-picture';
import { CupTalk } from './cup-talk';

export interface CupEntry {
  id: string;
  name: string;
  /** 이름 아래에 작게 보여줄 작품 이름 */
  work?: string;
  image: string | null;
}

function Card({ entry }: { entry: CupEntry }) {
  return <span className="cup-card">
    <span className="cup-image"><CupPicture name={entry.name} src={entry.image} sizes="(max-width: 700px) 45vw, 300px" /></span>
    <span className="cup-name">{entry.name}</span>
    {entry.work && <span className="cup-work">{entry.work}</span>}
  </span>;
}

/** 둘 중 하나씩 골라 1등을 뽑는 월드컵. 1등이 나오면 바로 옆(휴대폰은 바로 아래)에 댓글이 나온다. 1등 카드 안에 보여줄 것은 result로 받는다. 첫 대진은 받은 순서대로다. */
export function CupGame<T extends CupEntry>({ cupId, initialEntries, winnerTitle, result }: {
  cupId: string; initialEntries: T[]; winnerTitle: string; result: (winner: T, restart: () => void) => ReactNode;
}) {
  const [cup, setCup] = useState(() => startCup(initialEntries));
  const lastChoice = useRef(-Infinity);
  const title = useRef<HTMLHeadingElement>(null);
  const match = currentMatch(cup);
  const finished = !match;

  useEffect(() => {
    if (finished) title.current?.focus();
  }, [finished]);

  function pick(side: 0 | 1, time: number) {
    // 두 번 누르기가 바뀐 다음 대결까지 고르지 않게, 카드가 들어오는 동안은 받지 않는다.
    if (time - lastChoice.current < 400) return;
    lastChoice.current = time;
    setCup(choose(cup, side));
  }

  const restart = () => setCup(startCup(shuffle(initialEntries)));

  if (!match) {
    const winner = cup.round[0];
    return <div className="cup-finish"><section className="quiz-card quiz-result" aria-labelledby="cup-result-title">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, piece) => <i key={piece} style={{ left: `${(piece * 37) % 100}%`, animationDelay: `${(piece % 9) * 0.12}s` }} />)}
      </div>
      <div className="cup-winner cup-side"><Card entry={winner} /></div>
      <h2 ref={title} tabIndex={-1} id="cup-result-title">{winnerTitle} {winner.name}!</h2>
      {result(winner, restart)}
    </section>
    <CupTalk cupId={cupId} />
    <CupOthers cupId={cupId} winnerId={winner.id} entries={initialEntries} />
    </div>;
  }

  const label = matchLabel(cup);
  const note = byeNote(cup);
  return <section aria-label="대결">
    <div className="cup-status"><span role="status">{label}</span><button type="button" className="cup-restart" onClick={restart}>처음부터 다시</button></div>
    {note && <p className="cup-bye">{note}</p>}
    <div className="cup-match">
      {match.map((entry, side) => <button key={side} type="button" className="cup-side" aria-label={entry.work ? `${entry.name}, ${entry.work}` : entry.name}
        onClick={(event) => pick(side as 0 | 1, event.timeStamp)}>
        <Card key={`${label}-${entry.id}`} entry={entry} />
      </button>)}
      <span className="cup-vs" aria-hidden="true">VS</span>
    </div>
  </section>;
}
