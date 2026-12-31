import Link from 'next/link';
import type { Viewer, WorldcupResults } from '@cutlog/contracts';
import { Discussion } from '../app/board/discussion';
import { tierPath } from '../lib/tier';
import { cupResultsPath, josa } from '../lib/worldcup';
import type { CupEntry } from './cup-game';
import { CupRanks } from './cup-ranks';

/** 월드컵 하나의 결과 화면: 내가 뽑은 1등, 모두의 순위, 댓글. 회원이 만든 것과 최강자 월드컵이 함께 쓴다. */
export function CupResults({ id, title, playPath, spoiler, hidden = false, entries, results, viewer }: {
  id: string; title: string; playPath: string; spoiler: boolean; hidden?: boolean;
  entries: CupEntry[]; results: WorldcupResults; viewer: Viewer | null;
}) {
  const mine = entries.find((entry) => entry.id === results.myPick);
  const ranks = <CupRanks picks={results} entries={entries} />;
  return <>
    <nav className="breadcrumbs cup-breadcrumbs" aria-label="현재 위치">
      <Link href="/worldcups">월드컵 목록</Link><span aria-hidden="true">/</span><Link href={playPath}>{title}</Link>
    </nav>
    <article className="board-article cup-results">
      <h1>{title}</h1>
      {hidden && <p className="cup-hidden">관리자가 확인하고 가린 월드컵이에요. 만든 사람과 관리자만 볼 수 있어요.</p>}
      {mine && <p className="cup-my-pick">나는 <strong>{josa(mine.name, '을', '를')}</strong> 뽑았어요.</p>}
      <section className="cup-others" aria-labelledby="cup-others-title">
        <h2 id="cup-others-title">{mine ? '다른 사람들의 1등' : '모두의 1등'}</h2>
        {spoiler && results.total > 0
          ? <details className="spoiler"><summary>스포일러가 있을 수 있어요. 눌러서 보기</summary>{ranks}</details>
          : ranks}
      </section>
      <Link className="button button-primary" href={playPath}>{mine ? '다시 하기' : '월드컵 하러 가기'}</Link>{' '}
      <Link className="button button-ghost" href={tierPath(id)}>티어표 만들기</Link>
    </article>
    <Discussion kind="worldcups" id={id} path={cupResultsPath(id)} comments={results.comments} count={results.commentCount} spoiler={spoiler} viewer={viewer}
      closed={hidden ? '가려진 월드컵에는 댓글을 남길 수 없어요.' : ''} placeholder="왜 그 후보를 뽑았나요? 스포일러는 빼고 적어 주세요." />
  </>;
}
