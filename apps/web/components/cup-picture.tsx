'use client';

import Image from 'next/image';
import { useState } from 'react';
import { firstLetter } from '../lib/worldcup';

/** 월드컵 후보의 그림. 아직 못 받았거나 받지 못하면 이름 첫 글자를 보여준다. 그림이 바뀌는 곳에서는 key에 src를 준다. */
export function CupPicture({ name, src, sizes }: { name: string; src: string | null; sizes: string }) {
  const [state, setState] = useState<'loading' | 'loaded' | 'failed'>('loading');
  // 회원이 올린 사진은 이미 줄여 두었고, 가려지면 바로 안 보여야 해서 Next.js가 따로 저장하지 않게 한다.
  const uploaded = Boolean(src?.startsWith('/'));
  return <>
    {(!src || state !== 'loaded') && <span aria-hidden="true">{firstLetter(name)}</span>}
    {src && state !== 'failed' && <Image src={src} alt="" fill sizes={sizes} unoptimized={uploaded} className={uploaded ? 'whole' : undefined}
      onLoad={() => setState('loaded')} onError={() => setState('failed')} />}
  </>;
}
