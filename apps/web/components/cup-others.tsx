'use client';

import { MessageCircle, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { savePick, type PickResult } from '../app/worldcups/actions';
import { cupResultsPath } from '../lib/worldcup';
import type { CupEntry } from './cup-game';
import { CupRanks } from './cup-ranks';

/** 1등이 나오면 내 선택을 저장하고 다른 사람들의 1등을 보여준다. 저장하지 못해도 나머지 결과는 그대로 쓸 수 있다. */
export function CupOthers({ cupId, winnerId, entries }: { cupId: string; winnerId: string; entries: CupEntry[] }) {
  const [result, setResult] = useState<PickResult | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let left = false;
    savePick(cupId, winnerId).catch((): PickResult => ({ message: '내 선택을 저장하지 못했어요.', retry: true }))
      .then((saved) => { if (!left) setResult(saved); });
    return () => { left = true; };
  }, [cupId, winnerId, attempt]);

  return <section className="cup-others" aria-labelledby="cup-others-title">
    <h3 id="cup-others-title">다른 사람들의 1등</h3>
    {!result ? <p>다른 사람들의 선택을 불러오고 있어요…</p> : 'picks' in result ? <>
      <CupRanks picks={result.picks} entries={entries} />
      <Link className="button button-ghost" href={cupResultsPath(cupId)}><MessageCircle size={18} aria-hidden="true" /> {result.picks.commentCount ? `댓글 ${result.picks.commentCount}개 보기` : '첫 댓글 남기기'}</Link>
    </> : <>
      <p role="alert">{result.message}</p>
      {result.retry && <button type="button" className="button button-ghost" onClick={() => { setResult(null); setAttempt(attempt + 1); }}><RotateCcw size={17} aria-hidden="true" /> 다시 해 보기</button>}
    </>}
  </section>;
}
