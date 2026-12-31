'use client';

import Link from 'next/link';
import { Play, RotateCcw, Rows3 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { WorldcupCandidate, WorldcupDetail } from '@cutlog/contracts';
import { CupGame, type CupEntry } from '../../../components/cup-game';
import { CupOthers } from '../../../components/cup-others';
import { CupPicture } from '../../../components/cup-picture';
import { Duck } from '../../../components/duck';
import { tierPath } from '../../../lib/tier';
import { josa, photoPath, shuffle, userCupPath } from '../../../lib/worldcup';
import { ShareLetter } from '../../quiz/share-letter';

/** 시작 화면, 고르기, 결과. children은 시작 화면에만 나오는 고치기, 지우기, 신고다. */
export function CupPlay({ cup, friend, children }: { cup: WorldcupDetail; friend: WorldcupCandidate | null; children: ReactNode }) {
  // 시작할 때 섞은 후보. 시작하기 전에는 null
  const [entries, setEntries] = useState<CupEntry[] | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const playing = entries !== null;

  useEffect(() => {
    // 누른 버튼이 사라지므로 키보드와 화면을 주제로 옮긴다.
    if (playing) heading.current?.focus();
  }, [playing]);

  if (!entries) return <>
    <nav className="breadcrumbs" aria-label="현재 위치"><Link href="/worldcups">월드컵 목록</Link></nav>
    <section className="quiz-card cup-start" aria-labelledby="cup-title">
      {friend && <p className="challenge"><Duck /><span>친구는 <strong>{josa(friend.name, '을', '를')}</strong> 뽑았어요. 당신은요?</span></p>}
      <h1 id="cup-title">{cup.title}</h1>
      <p className="cup-start-meta">{cup.nickname}님이 만들었어요 · {cup.size}강 · {cup.candidateCount - 1}번 골라요</p>
      {cup.candidateCount < cup.size && <p className="cup-start-meta">후보가 {cup.candidateCount}개라 짝이 안 맞는 판에는 하나가 부전승이에요. 누가 될지는 할 때마다 달라요.</p>}
      {cup.preview.length > 0 && <div className="cup-row-pictures" aria-hidden="true">{cup.preview.map(({ id, name, photoId }) =>
        <span key={id} className="cup-row-picture"><CupPicture key={photoId} name={name} src={photoPath(photoId)} sizes="200px" /></span>)}</div>}
      {cup.spoiler && <p className="cup-spoiler"><strong>스포일러가 있어요.</strong> 아직 작품을 다 보지 않았다면 조심하세요.</p>}
      <button type="button" className="button button-primary cup-start-button"
        onClick={() => setEntries(shuffle(cup.candidates).map(({ id, name, photoId }) => ({ id, name, image: photoPath(photoId) })))}>
        <Play size={19} aria-hidden="true" /> 시작하기
      </button>
      <Link className="button button-ghost cup-tier-button" href={tierPath(cup.id)}><Rows3 size={18} aria-hidden="true" /> 티어표 만들기</Link>
      {!cup.hidden && <ShareLetter button="친구에게 보내기" label="친구에게 보낼 글" path={userCupPath(cup.id)} text={`[${cup.title}] 하나만 골라 봐요!`} />}
      {children}
    </section>
  </>;

  return <>
    <h1 ref={heading} tabIndex={-1} className="cup-play-title">{cup.title}</h1>
    <CupGame initialEntries={entries} winnerTitle="내가 뽑은 1등은" result={(winner, restart) => <>
      {friend && <p className="challenge-result">{friend.id === winner.id ? '친구와 생각이 같아요!' : `친구는 ${josa(friend.name, '을', '를')} 뽑았어요. 서로 이유를 물어볼까요?`}</p>}
      {!cup.hidden && <ShareLetter button="친구에게 결과 보내기" label="친구에게 보낼 결과" path={userCupPath(cup.id, winner.id)}
        text={`[${cup.title}] 나는 ${josa(winner.name, '을', '를')} 뽑았어요. 같은 생각이에요?`} />}
      <CupOthers cupId={cup.id} winnerId={winner.id} entries={entries} />
      <div className="quiz-result-actions">
        <button type="button" className="button button-ghost" onClick={restart}><RotateCcw size={17} aria-hidden="true" /> 다시 하기</button>
        <Link className="button button-ghost" href={tierPath(cup.id)}><Rows3 size={17} aria-hidden="true" /> 티어표 만들기</Link>
        <Link className="button button-ghost" href="/worldcups">다른 월드컵 보기</Link>
        <Link className="button button-ghost" href="/quiz">덕력 테스트 하러 가기</Link>
      </div>
    </>} />
  </>;
}
