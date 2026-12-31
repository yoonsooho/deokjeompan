'use client';

import { Download, RotateCcw, Share2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Tier } from '../lib/tier';
import { drawTiers } from '../lib/tier-picture';
import type { CupEntry } from './cup-game';
import { Modal } from './modal';

/** 완성한 티어표를 그림으로 만들어 보여주고, 저장하거나 보내는 창 */
export function TierPicture({ title, tiers, entries, spoiler, onClose }: { title: string; tiers: Tier[]; entries: CupEntry[]; spoiler: boolean; onClose: () => void }) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{ url: string; file: File; canShare: boolean } | 'failed' | null>(null);

  useEffect(() => {
    let url = '';
    let closed = false;
    drawTiers({ title, tiers, entries, spoiler }).then((blob) => {
      if (closed) return;
      const file = new File([blob], 'deokjeompan-tier.png', { type: 'image/png' });
      url = URL.createObjectURL(blob);
      setResult({ url, file, canShare: Boolean(navigator.canShare?.({ files: [file] })) });
    }).catch(() => { if (!closed) setResult('failed'); });
    return () => {
      closed = true;
      if (url) URL.revokeObjectURL(url);
    };
    // 창이 떠 있는 동안 티어표는 바뀌지 않는다.
  }, [attempt]);

  async function share(file: File) {
    try {
      await navigator.share({ files: [file] });
    } catch {
      // 보내기를 취소해도 그림은 창에 그대로 있다.
    }
  }

  return <Modal label="티어표 그림" className="tier-picture" onClose={onClose}>{(close) => <>
    <p role="status" className="confirm-title">{result === null ? '그림을 만들고 있어요…' : result === 'failed' ? '그림을 만들지 못했어요.' : '티어표가 완성됐어요!'}</p>
    {result === 'failed' && <p>다시 해 보거나 화면을 캡처해 주세요.</p>}
    {result && result !== 'failed' && <>
      <img src={result.url} alt={`내가 만든 ${title}`} />
      <p className="form-help">저장이 안 되면 그림을 길게 누르거나 화면을 캡처해 주세요.</p>
    </>}
    <div className="confirm-buttons">
      <button type="button" className="button button-ghost" onClick={close}>닫기</button>
      {result === 'failed' && <button type="button" className="button button-primary" onClick={() => { setResult(null); setAttempt(attempt + 1); }}><RotateCcw size={18} aria-hidden="true" /> 다시 만들기</button>}
      {result && result !== 'failed' && <>
        {result.canShare && <button type="button" className="button button-ghost" onClick={() => share(result.file)}><Share2 size={18} aria-hidden="true" /> 그림 보내기</button>}
        <a className="button button-primary" href={result.url} download={result.file.name}><Download size={18} aria-hidden="true" /> 그림 저장하기</a>
      </>}
    </div>
  </>}</Modal>;
}
