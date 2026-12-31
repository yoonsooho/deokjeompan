import type { WorldcupPicks } from '@cutlog/contracts';
import type { CupEntry } from './cup-game';
import { CupPicture } from './cup-picture';

/** 다른 사람들의 1등. 누가 뽑았는지는 보여주지 않고 사람 수만 보여준다. */
export function CupRanks({ picks: { total, ranks, myPick }, entries }: { picks: WorldcupPicks; entries: CupEntry[] }) {
  if (total === 0) return <p>아직 아무도 고르지 않았어요. 첫 번째로 골라 볼까요?</p>;
  if (total === 1 && myPick) return <p>첫 번째로 골랐어요! 친구에게 보내면 친구의 선택도 여기에 모여요.</p>;
  const rows = ranks.flatMap((row) => {
    const entry = entries.find(({ id }) => id === row.candidateId);
    return entry ? <li key={row.candidateId} className={row.candidateId === myPick ? 'mine' : undefined}>
      <span className="cup-rank">{row.rank}위</span>
      <span className="cup-rank-picture"><CupPicture key={entry.image} name={entry.name} src={entry.image} sizes="48px" /></span>
      <span className="cup-rank-text">
        <span><strong>{entry.name}</strong>{row.candidateId === myPick && <em>내 선택</em>}<b>{row.count}명</b></span>
        <span className="cup-rank-bar" aria-hidden="true"><i style={{ width: `${row.count / total * 100}%` }} /></span>
      </span>
    </li> : [];
  });
  return <>
    <p>모두 {total}명이 골랐어요</p>
    <ol className="cup-ranks">{rows.slice(0, 5)}</ol>
    {/* 고르는 사이 만든 사람이 후보를 바꾸면, 시작할 때 받은 목록에 없는 후보가 있다. */}
    {rows.length < ranks.length && <p>그 사이 새로 들어온 후보가 있어요. 댓글 화면에서 모두 볼 수 있어요.</p>}
    {rows.length > 5 && <details className="cup-ranks-more"><summary>나머지 순위 보기</summary><ol className="cup-ranks">{rows.slice(5)}</ol></details>}
  </>;
}
