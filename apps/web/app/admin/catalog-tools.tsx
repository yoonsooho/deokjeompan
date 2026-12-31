'use client';

import { Download, Trash2 } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useState, useTransition } from 'react';
import type { AnilistCandidate, CatalogEntrySummary } from '@cutlog/contracts';
import { importMany, removeAnime, renameAnime, type AdminState } from './actions';
import { ask } from '../../components/confirm';
import { josa } from '../../lib/worldcup';

/** 여러 작품을 골라 한꺼번에 가져오기 */
export function BulkImport({ items }: { items: AnilistCandidate[] }) {
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [state, setState] = useState<AdminState | null>(null);
  const [pending, startTransition] = useTransition();
  const available = items.filter((item) => !item.importedSlug && item.year);
  const chosen = available.filter((item) => picked.has(item.anilistId));
  const all = available.length > 0 && chosen.length === available.length;

  function toggle(id: number) {
    const next = new Set(picked);
    if (!next.delete(id)) next.add(id);
    setPicked(next);
  }

  return <>
    <div className="bulk-bar">
      <label className="checkbox"><input type="checkbox" checked={all} disabled={!available.length || pending}
        onChange={() => setPicked(new Set(all ? [] : available.map((item) => item.anilistId)))} /> 이 화면 모두 고르기</label>
      <button className="button button-primary" type="button" disabled={!chosen.length || pending}
        onClick={() => startTransition(async () => setState(await importMany(chosen.map((item) => item.anilistId))))}>
        <Download size={16} aria-hidden="true" /> {pending ? '가져오는 중…' : `고른 ${chosen.length}개 가져오기`}
      </button>
    </div>
    <p className={`form-status ${state?.status ?? ''}`} role="status">{state?.message}</p>
    <ul className="bulk-grid">{items.map((item) => <li key={item.anilistId}>
      <label className={`bulk-card${item.importedSlug ? ' added' : ''}`}>
        <input type="checkbox" checked={Boolean(item.importedSlug) || picked.has(item.anilistId)} disabled={Boolean(item.importedSlug) || !item.year || pending} onChange={() => toggle(item.anilistId)} />
        <span className="admin-cover">{item.cover && <Image src={item.cover} alt="" fill sizes="60px" />}</span>
        <span className="admin-info"><strong>{item.title}</strong><span>{item.originalTitle}</span>
          <span>{item.importedSlug ? '이미 있음' : [item.year ?? '연도 미정', item.format, item.episodeCount ? `${item.episodeCount}화` : null].filter(Boolean).join(' · ')}</span></span>
      </label>
    </li>)}</ul>
  </>;
}

/** 등록한 작품 한 줄: 제목 고치기, 지우기 */
export function CatalogRow({ anime }: { anime: CatalogEntrySummary }) {
  const [title, setTitle] = useState(anime.title);
  const [state, setState] = useState<AdminState | null>(null);
  const [pending, startTransition] = useTransition();
  return <li className="admin-result">
    <div className="admin-cover"><Image src={anime.cover} alt="" fill sizes="60px" /></div>
    <form className="catalog-form" onSubmit={(event) => {
      event.preventDefault();
      startTransition(async () => setState(await renameAnime(anime.slug, title)));
    }}>
      <label className="sr-only" htmlFor={`title-${anime.slug}`}>제목</label>
      <div><input id={`title-${anime.slug}`} required maxLength={100} value={title} onChange={(event) => { setTitle(event.target.value); setState(null); }} disabled={pending} />
        {title.trim() !== anime.title && <button className="button button-primary" type="submit" disabled={pending}>저장</button>}</div>
      <span className="admin-info"><span>{anime.originalTitle}</span>
        <span>{anime.year} · {anime.episodeCount}화 · 리뷰 {anime.reviewCount}개 · {anime.source === 'seed' ? '기본 작품' : anime.addedBy ? `${anime.addedBy}님이 추가` : 'AniList'}</span></span>
      <span className={`form-status ${state?.status ?? ''}`} role="status">{state?.message}</span>
    </form>
    <Link className="subtle-link" href={`/admin/quiz/${anime.slug}`}>{anime.hasQuiz ? '퀴즈 고치기' : '퀴즈 만들기'}</Link>
    <Link className="subtle-link" href={`/anime/${anime.slug}`}>보기</Link>
    {anime.canDelete && <button className="text-button" type="button" disabled={pending} aria-label={`${anime.title} 지우기`} onClick={async () => {
      if (await ask(`${josa(anime.title, '을', '를')} 덕점판에서 지울까요?`, { ok: '지우기' })) startTransition(async () => setState(await removeAnime(anime.slug)));
    }}><Trash2 size={16} aria-hidden="true" /> 지우기</button>}
  </li>;
}
