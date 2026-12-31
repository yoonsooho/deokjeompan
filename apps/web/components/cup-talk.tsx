'use client';

import { RotateCcw } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Discussion } from '../app/board/discussion';
import { CommentsChanged } from '../app/board/forms';
import { loadTalk, type Talk } from '../app/worldcups/actions';
import { cupResultsPath } from '../lib/worldcup';

/** 1등이 나온 화면에서 바로 읽고 쓰는 댓글. 화면을 옮기면 방금 뽑은 1등이 사라지므로 그 자리에서 불러온다. */
export function CupTalk({ cupId }: { cupId: string }) {
  const [talk, setTalk] = useState<Talk | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const result = await loadTalk(cupId).catch(() => ({ message: '댓글을 불러오지 못했어요.' }));
    // 다시 불러오지 못해도 보이던 댓글은 남겨 둔다.
    if ('message' in result) setError(result.message);
    else setTalk(result);
  }, [cupId]);

  useEffect(() => { void load(); }, [load]);

  return <div className="cup-talk">
    {talk ? <CommentsChanged value={load}>
      {/* 스포일러 안내는 시작할 때 이미 봤으므로 다시 접지 않는다. */}
      <Discussion kind="worldcups" id={cupId} path={cupResultsPath(cupId)} {...talk} spoiler={false} latestFirst
        closed={talk.viewer && !talk.canComment ? '가려진 월드컵에는 댓글을 남길 수 없어요.' : ''} placeholder="왜 그 후보를 뽑았나요? 스포일러는 빼고 적어 주세요." />
    </CommentsChanged> : !error && <p className="cup-talk-note" role="status">댓글을 불러오고 있어요…</p>}
    {error && <p className="cup-talk-note"><span role="alert">{error}</span>{' '}
      <button type="button" className="text-button" onClick={load}><RotateCcw size={15} aria-hidden="true" /> 댓글 다시 불러오기</button></p>}
  </div>;
}
