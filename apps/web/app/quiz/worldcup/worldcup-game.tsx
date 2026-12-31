'use client';

import Image from 'next/image';
import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { choose, currentMatch, fighterImage, josa, matchLabel, shuffle, startCup, worldcupPath, type Fighter } from '../../../lib/worldcup';
import { ShareLetter } from '../share-letter';

type Entry = Fighter & { hasQuiz: boolean };

function Card({ fighter }: { fighter: Entry }) {
  // 그림을 받지 못하면 깨진 그림 대신 이름 첫 글자를 보여준다.
  const [failed, setFailed] = useState(false);
  return <span className="cup-card">
    <span className="cup-image">{!failed ? <Image src={fighterImage(fighter)} alt="" fill sizes="(max-width: 700px) 45vw, 300px" onError={() => setFailed(true)} /> : <span aria-hidden="true">{fighter.name[0]}</span>}</span>
    <span className="cup-name">{fighter.name}</span>
    <span className="cup-work">{fighter.work}</span>
  </span>;
}

export function WorldcupGame({ initialEntries, friend }: { initialEntries: Entry[]; friend: Fighter | null }) {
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
    return <section className="quiz-card quiz-result" aria-labelledby="cup-result-title">
      <div className="confetti" aria-hidden="true">
        {Array.from({ length: 28 }, (_, piece) => <i key={piece} style={{ left: `${(piece * 37) % 100}%`, animationDelay: `${(piece % 9) * 0.12}s` }} />)}
      </div>
      <div className="cup-winner cup-side"><Card fighter={winner} /></div>
      <h2 ref={title} tabIndex={-1} id="cup-result-title">내가 뽑은 최강자는 {winner.name}!</h2>
      {friend && <p className="challenge-result">{friend.id === winner.id ? '친구와 생각이 같아요!' : `친구는 ${josa(friend.name, '을', '를')} 뽑았어요. 누가 맞는지 따져 볼까요?`}</p>}
      <ShareLetter button="친구에게 결과 보내기" label="친구에게 보낼 결과" path={worldcupPath(winner.id)}
        text={`내가 뽑은 애니 최강자는 ${winner.name}! 같은 생각이에요?`} />
      <div className="quiz-result-actions">
        <Link className="button button-ghost" href={winner.hasQuiz ? `/anime/${winner.slug}/quiz` : '/quiz'}>
          {winner.hasQuiz ? `${winner.work} 덕력 테스트 하기` : '덕력 테스트 고르러 가기'}
        </Link>
        <button type="button" className="button button-ghost" onClick={restart}><RotateCcw size={17} aria-hidden="true" /> 다시 하기</button>
      </div>
    </section>;
  }

  const label = matchLabel(cup);
  return <section aria-label="대결">
    <div className="cup-status"><span role="status">{label}</span><button type="button" className="cup-restart" onClick={restart}>처음부터 다시</button></div>
    <div className="cup-match">
      {match.map((fighter, side) => <button key={side} type="button" className="cup-side" aria-label={`${fighter.name}, ${fighter.work}`}
        onClick={(event) => pick(side as 0 | 1, event.timeStamp)}>
        <Card key={`${label}-${fighter.id}`} fighter={fighter} />
      </button>)}
      <span className="cup-vs" aria-hidden="true">VS</span>
    </div>
  </section>;
}
