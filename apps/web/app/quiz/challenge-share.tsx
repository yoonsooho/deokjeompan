'use client';

import { Check, Copy, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { challengePath } from '../../lib/challenge';

/** 도전장 보내기. 누르면 바로 복사하고, 다시 복사하거나 공유 창을 열 수 있는 칸을 펼친다. */
export function ChallengeShare({ slug, title, score, total }: { slug: string; title: string; score: number; total: number }) {
  const [letter, setLetter] = useState<{ text: string; url: string; canShare: boolean } | null>(null);
  const [state, setState] = useState<'copied' | 'failed' | ''>('');
  const field = useRef<HTMLTextAreaElement>(null);

  async function copy(message: string) {
    setState('');
    let copied = false;
    try {
      await navigator.clipboard.writeText(message);
      copied = true;
    } catch {
      // 카카오톡 같은 앱 안의 브라우저는 위 방법을 막기도 해서, 글을 선택해 예전 방식으로 한 번 더 해 본다.
      field.current?.focus();
      field.current?.select();
      try {
        copied = Boolean(field.current) && document.execCommand('copy');
      } catch {
        // 둘 다 안 되면 선택된 글을 직접 복사하게 안내한다.
      }
    }
    setState(copied ? 'copied' : 'failed');
  }

  function open() {
    const text = `${title} 덕력 테스트 ${total}문제 중 ${score}개 맞혔어요! 나보다 잘할 수 있어요?`;
    const url = window.location.origin + challengePath(slug, score);
    // 복사가 막힌 곳에서는 글 칸에서 복사하므로, 칸을 먼저 그린 다음 복사한다.
    flushSync(() => setLetter({ text, url, canShare: typeof navigator.share === 'function' }));
    void copy(`${text}\n${url}`);
  }

  async function share() {
    if (!letter) return;
    try {
      await navigator.share({ text: letter.text, url: letter.url });
    } catch {
      // 공유 창을 닫았거나 열지 못해도 링크는 이미 화면에 있다.
    }
  }

  if (!letter) return <button type="button" className="button button-primary challenge-send" onClick={open}>
    <Share2 size={19} aria-hidden="true" /> 친구에게 도전장 보내기
  </button>;

  const message = `${letter.text}\n${letter.url}`;
  return <div className="challenge-letter">
    <p role="status">{state === 'copied' ? '복사했어요! 친구와의 대화창에 붙여 넣으면 돼요.' : state === 'failed' ? '복사하지 못했어요. 아래 글을 길게 눌러 복사해 주세요.' : ''}</p>
    <textarea ref={field} readOnly rows={5} aria-label="친구에게 보낼 도전장" value={message} onFocus={(event) => event.currentTarget.select()} />
    <div className="challenge-buttons">
      <button type="button" className="button button-primary" onClick={() => copy(message)}>
        {state === 'copied' ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />} {state === 'copied' ? '다시 복사하기' : '복사하기'}
      </button>
      {letter.canShare && <button type="button" className="button button-ghost" onClick={share}><Share2 size={18} aria-hidden="true" /> 앱으로 보내기</button>}
    </div>
  </div>;
}
