import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Plus, Search } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { AnimeSearch } from '@cutlog/contracts';
import { Duck } from '../../components/duck';
import { SessionHeader } from '../../components/session-header';
import { api } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { sessionAuthorization } from '../../lib/session';
import { addAnime } from './actions';
import '../admin/admin.css';

export const metadata: Metadata = { title: '작품 추가하기', robots: { index: false } };

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export default async function AddAnime({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 100);
  const headers = await sessionAuthorization();
  const response = headers && await api(`/anilist?${new URLSearchParams({ q })}`, { headers, signal: AbortSignal.timeout(15000) });
  if (!response || response.status === 401) redirect(loginPath(`/add${q ? `?${new URLSearchParams({ q })}` : ''}`));
  const data = response.ok ? await response.json() as AnimeSearch : null;
  const failure = response.status === 429 ? '검색이 잠시 몰렸어요. 1분 뒤에 다시 해 주세요.' : '작품을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
  const error = data ? first(params.error) : failure;

  return <>
    <SessionHeader />
    <main className="wrap calm-main admin-main add-main">
      <header className="admin-heading"><div>
        <h1>작품 추가하기</h1>
        <p>보고 싶은 작품이 덕점판에 없으면 직접 추가해 주세요. {data && (data.remaining ? `오늘 ${data.remaining}개 더 추가할 수 있어요.` : '오늘은 다 추가했어요. 내일 다시 할 수 있어요.')}</p>
      </div></header>
      <form className="admin-search" action="/add" role="search">
        <Search size={18} aria-hidden="true" />
        <input name="q" type="search" aria-label="추가할 작품 검색" placeholder="작품 제목 (예: 나루토, naruto)" maxLength={100} defaultValue={q} />
        <button className="button button-primary" type="submit">찾기</button>
      </form>
      {error && <p className="form-status error" role="alert">{error}</p>}
      {q && data?.items.length === 0 && <div className="empty-state"><Duck />
        <p>“{q}”를 찾지 못했어요. 한글로 안 나오면 영어 제목이나 일본어 발음(예: kimetsu no yaiba)으로 다시 찾아 보세요.</p></div>}
      <ul className="admin-results">{data?.items.map((item) => <li key={item.anilistId} className="admin-result">
        <div className="admin-cover">{item.cover && <Image src={item.cover} alt="" fill sizes="60px" />}</div>
        <div className="admin-info">
          <strong>{item.title}</strong><span>{item.originalTitle}</span>
          <span>{[item.year ?? '연도 미정', item.episodeCount ? `${item.episodeCount}화` : null].filter(Boolean).join(' · ')}</span>
        </div>
        {item.importedSlug
          ? <Link className="button button-ghost" href={`/anime/${item.importedSlug}`}>이미 있어요 · 보기</Link>
          : <form action={addAnime}>
            <input type="hidden" name="anilistId" value={item.anilistId} /><input type="hidden" name="q" value={q} />
            <button className="button button-primary" type="submit" disabled={!item.year || !data.remaining}><Plus size={17} aria-hidden="true" /> 추가하기</button>
          </form>}
      </li>)}</ul>
    </main>
  </>;
}
