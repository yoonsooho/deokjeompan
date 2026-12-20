import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Download, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { AnilistCandidate } from '@cutlog/contracts';
import { SessionHeader } from '../../components/session-header';
import { api } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { getViewer, sessionAuthorization } from '../../lib/session';
import { importAnime, refreshCatalog } from './actions';
import './admin.css';

export const metadata: Metadata = { title: '작품 관리', robots: { index: false } };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const q = first(params.q).slice(0, 100);
  const headers = await sessionAuthorization();
  if (!headers || !(await getViewer())) redirect(loginPath(`/admin${q ? `?${new URLSearchParams({ q })}` : ''}`));

  const response = await api(`/admin/anilist?${new URLSearchParams({ q })}`, { headers, signal: AbortSignal.timeout(15000) });
  if (response.status === 403) {
    return <>
      <SessionHeader />
      <main className="wrap admin-main">
        <div className="empty-state"><ShieldAlert size={28} aria-hidden="true" /><p>관리자 계정만 사용할 수 있어요.</p></div>
      </main>
    </>;
  }
  const candidates = response.ok ? await response.json() as AnilistCandidate[] : [];
  const error = response.ok ? first(params.error) : 'AniList 검색에 실패했어요. 잠시 후 다시 시도해 주세요.';
  const refreshed = first(params.refreshed);

  return <>
    <SessionHeader />
    <main className="wrap admin-main">
      <header className="admin-heading">
        <div>
          <h1>작품 관리</h1>
          <p>AniList에서 작품을 찾아 덕점판에 추가해요. 가져온 작품은 퀴즈 없이 바로 리뷰를 쓸 수 있어요.</p>
        </div>
        <form action={refreshCatalog}>
          <button className="button button-ghost" type="submit"><RefreshCw size={16} aria-hidden="true" /> 전체 새로고침</button>
        </form>
      </header>
      {refreshed && <p className="form-status success" role="status">
        {refreshed === '0' ? '새로고침했어요. 바뀐 작품 정보는 없어요.' : `가져온 작품 ${refreshed}개의 정보를 최신으로 갱신했어요.`}
      </p>}
      {error && <p className="form-status error" role="alert">{error}</p>}
      <form className="admin-search" action="/admin" role="search">
        <Search size={18} aria-hidden="true" />
        <input name="q" type="search" aria-label="AniList 작품 검색" placeholder="작품 이름 (영어·일본어 로마자가 잘 찾아져요)" maxLength={100} defaultValue={q} />
        <button className="button button-primary" type="submit">AniList 검색</button>
      </form>
      {q && !candidates.length && !error && <div className="empty-state"><p>“{q}”에 해당하는 작품이 없어요.</p></div>}
      <ul className="admin-results">
        {candidates.map((item) => <li key={item.anilistId} className="admin-result">
          <div className="admin-cover">{item.cover && <Image src={item.cover} alt="" fill sizes="60px" />}</div>
          <div className="admin-info">
            <strong>{item.title}</strong>
            <span>{item.originalTitle}</span>
            <span>{[item.year ?? '연도 미정', item.format, item.episodeCount ? `${item.episodeCount}화` : null].filter(Boolean).join(' · ')}</span>
          </div>
          {item.importedSlug
            ? <Link className="button button-ghost" href={`/anime/${item.importedSlug}`}>추가됨 · 보기</Link>
            : <form action={importAnime}>
              <input type="hidden" name="anilistId" value={item.anilistId} />
              <input type="hidden" name="q" value={q} />
              <button className="button button-primary" type="submit" disabled={!item.year}><Download size={16} aria-hidden="true" /> 가져오기</button>
            </form>}
        </li>)}
      </ul>
    </main>
  </>;
}
