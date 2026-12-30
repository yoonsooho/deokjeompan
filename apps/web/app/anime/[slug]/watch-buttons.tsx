'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import type { WatchStatus } from '@cutlog/contracts';
import { watchLabels } from '../../../lib/watch-labels';
import { setWatchStatus } from './watch-actions';

/** 한 번 누르면 표시하고, 같은 것을 다시 누르면 목록에서 뺀다. */
export function WatchButtons({ slug, initial, joinHref }: { slug: string; initial: WatchStatus | null; joinHref: string | null }) {
  const [status, setStatus] = useState(initial);
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  const router = useRouter();
  return <div className="watch-buttons" role="group" aria-label="내 애니 목록">
    {watchLabels.map(([value, label]) => <button key={value} type="button" aria-pressed={status === value} disabled={pending} onClick={() => {
      if (joinHref) return router.push(joinHref);
      const previous = status;
      const next = status === value ? null : value;
      setStatus(next);
      startTransition(async () => {
        const error = await setWatchStatus(slug, next);
        if (error) setStatus(previous);
        setMessage(error);
      });
    }}>{label}</button>)}
    <span role="status">{message}</span>
  </div>;
}
