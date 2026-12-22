'use client';

import { useState } from 'react';
import { Duck } from './duck';

const lines = ['꽥!', '한 화만 더!', '퀴즈 풀래?', '덕력 충전!', '오늘은 뭐 봤어?'];

/** 누르면 점프하면서 한마디 하는 덕이 */
export function JumpingDuck() {
  const [jumps, setJumps] = useState(0);
  return <button type="button" className="duck-button" onClick={() => setJumps(jumps + 1)} aria-label="덕이 점프시키기">
    <span key={`line-${jumps}`} className={jumps ? 'duck-line pop' : 'duck-line'} aria-live="polite">{jumps ? lines[(jumps - 1) % lines.length] : '눌러 봐!'}</span>
    <span key={jumps} className={jumps ? 'duck-body jump' : 'duck-body'}><Duck /></span>
    <span className="duck-shadow" />
  </button>;
}
