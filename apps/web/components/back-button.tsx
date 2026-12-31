'use client';

import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, type MouseEvent } from 'react';
import { backPath } from '../lib/back-path';

/** 브라우저가 알려 주는 지나온 화면. 같은 사이트 것만 들어 있다. 아직 TypeScript에 없어서 쓰는 것만 적는다. */
interface PageHistory {
  currentEntry: { index: number } | null;
  entries(): { key: string; url: string | null }[];
  traverseTo(key: string): unknown;
}

let firstPath: string | null = null;
let moved = false;

const pageOf = (url: string | null) => url && url.split('#')[0];

/** 앞서 본 덕점판 화면으로 간다. 없으면 false */
function goBack() {
  const pages = (window as { navigation?: PageHistory }).navigation;
  if (!pages) {
    if (moved) history.back();
    return moved;
  }
  // 고친 뒤처럼 같은 화면이 이어져 있으면, 눌러도 그대로인 것처럼 보이지 않게 건너뛴다.
  const before = pages.entries().slice(0, pages.currentEntry?.index ?? 0).findLast(({ url }) => pageOf(url) !== pageOf(location.href));
  if (before) pages.traverseTo(before.key);
  return Boolean(before);
}

/** 맨 위 메뉴의 뒤로 가기. 링크로 바로 들어와 앞 화면이 없으면 한 단계 위 화면으로 간다. 홈에는 없다. */
export function BackButton() {
  const pathname = usePathname();
  useEffect(() => {
    firstPath ??= pathname;
    if (pathname !== firstPath) moved = true;
  }, [pathname]);

  const parent = backPath(pathname);
  if (!parent) return null;
  const click = (event: MouseEvent) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (goBack()) event.preventDefault();
  };
  return <Link className="back-button" href={parent} prefetch={false} onClick={click} aria-label="뒤로 가기" title="뒤로 가기"><ArrowLeft size={24} strokeWidth={2.75} aria-hidden="true" /></Link>;
}
