import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Download, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { AnilistBrowse, AnilistCandidate, BackupStatus, CatalogEntrySummary, Report, WorldcupPhotoUsage } from '@cutlog/contracts';
import { Pager, paginate } from '../../components/pager';
import { SessionHeader } from '../../components/session-header';
import { api } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { getViewer, sessionAuthorization } from '../../lib/session';
import { importAnime, refreshCatalog } from './actions';
import { BackupView } from './backup-view';
import { BulkImport, CatalogRow } from './catalog-tools';
import { ReportRow } from './report-row';
import './admin.css';

export const metadata: Metadata = { title: '작품 관리', robots: { index: false } };

const views = [['', '하나씩 찾기'], ['browse', '여러 개 가져오기'], ['list', '등록한 작품'], ['reports', '신고'], ['backup', '백업']] as const;
const seasons = [['WINTER', '1분기 (1~3월)'], ['SPRING', '2분기 (4~6월)'], ['SUMMER', '3분기 (7~9월)'], ['FALL', '4분기 (10~12월)']] as const;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value)?.trim() ?? '';
}

function adminLink(filters: Record<string, string>) {
  const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value));
  return `/admin${query.size ? `?${query}` : ''}`;
}

export default async function AdminPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const view = views.find(([value]) => value === first(params.view))?.[0] ?? '';
  const q = first(params.q).slice(0, 100);
  const headers = await sessionAuthorization();
  if (!headers || !(await getViewer())) redirect(loginPath(adminLink({ view, q })));

  const korea = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const thisYear = korea.getUTCFullYear();
  // 고르지 않았으면 지금 시즌, 'all'이면 모든 시기
  const season = first(params.season) === 'all' ? 'all'
    : seasons.find(([value]) => value === first(params.season))?.[0] ?? seasons[Math.floor(korea.getUTCMonth() / 3)][0];
  const year = /^(19|20)\d{2}$/.test(first(params.year)) ? first(params.year) : String(thisYear);
  const page = first(params.page) || '1';

  const path = view === 'browse' ? `/admin/anilist/browse?${new URLSearchParams({ page, ...(season !== 'all' && { year, season }) })}`
    : view === 'backup' ? '/admin/backup' : view === 'reports' ? '/admin/reports' : view === 'list' ? '/admin/anime' : `/admin/anilist?${new URLSearchParams({ q })}`;
  const response = await api(path, { headers, signal: AbortSignal.timeout(15000) });
  if (response.status === 403) {
    return <>
      <SessionHeader />
      <main className="wrap admin-main">
        <div className="empty-state"><ShieldAlert size={28} aria-hidden="true" /><p>관리자 계정만 사용할 수 있어요.</p></div>
      </main>
    </>;
  }
  const data: unknown = await response.json().catch(() => null);
  const failure = (data as { message?: string } | null)?.message ?? '불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
  // 사진 쓴 양을 못 가져와도 백업은 받을 수 있어야 한다.
  const photos = view === 'backup' && response.ok ? await api('/admin/worldcup-photos', { headers }).then((answer) => answer.ok ? answer.json() as Promise<WorldcupPhotoUsage> : null).catch(() => null) : null;
  const error = response.ok ? first(params.error) : failure;
  const refreshed = first(params.refreshed);

  return <>
    <SessionHeader />
    <main className="wrap calm-main admin-main">
      <header className="admin-heading">
        <div>
          <h1>작품 관리</h1>
          <p>AniList에서 작품을 찾아 덕점판에 추가해요. 퀴즈가 없는 작품은 바로 리뷰를 쓸 수 있고, ‘등록한 작품’에서 퀴즈를 만들 수 있어요.</p>
        </div>
      </header>
      <nav className="tabs" aria-label="관리 메뉴">{views.map(([value, label]) =>
        <Link key={label} href={adminLink({ view: value })} aria-current={value === view ? 'page' : undefined}>{label}</Link>)}</nav>
      {refreshed && <p className="form-status success" role="status">
        {refreshed === '0' ? '새로고침했어요. 바뀐 작품 정보는 없어요.' : `가져온 작품 ${refreshed}개의 정보를 최신으로 갱신했어요.`}
      </p>}
      {error && <p className="form-status error" role="alert">{error}</p>}
      {view === '' && <SearchView q={q} candidates={response.ok ? data as AnilistCandidate[] : null} />}
      {view === 'browse' && <>
        <form className="admin-filter" action="/admin">
          <input type="hidden" name="view" value="browse" />
          <label>시기 <select key={season} name="season" defaultValue={season}>
            <option value="all">모든 시기 인기순</option>{seasons.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          <label>연도 <select key={year} name="year" defaultValue={year}>
            {Array.from({ length: thisYear + 1 - 1980 + 1 }, (_, index) => thisYear + 1 - index).map((value) => <option key={value}>{value}</option>)}
          </select></label>
          <button className="button button-ghost" type="submit">보기</button>
        </form>
        {response.ok && <BrowseView data={data as AnilistBrowse} link={(next) => adminLink({ view, season, year, page: String(next) })} />}
      </>}
      {view === 'reports' && response.ok && <ReportsView reports={data as Report[]} />}
      {view === 'backup' && response.ok && <BackupView status={data as BackupStatus} photos={photos} />}
      {view === 'list' && response.ok && <ListView works={data as CatalogEntrySummary[]} q={q} page={page} />}
    </main>
  </>;
}

function ReportsView({ reports }: { reports: Report[] }) {
  if (!reports.length) return <div className="empty-state"><p>처리할 신고가 없어요.</p></div>;
  return <ul className="admin-results">{reports.map((report) => <ReportRow key={`${report.kind}-${report.id}`} report={report} />)}</ul>;
}

function BrowseView({ data, link }: { data: AnilistBrowse; link: (page: number) => string }) {
  if (!data.items.length) return <div className="empty-state"><p>이 시기의 작품이 없어요.</p></div>;
  return <>
    <BulkImport key={data.items[0].anilistId} items={data.items} />
    <Pager page={data.page} hasNext={data.hasNext} label={`${data.page}쪽`} link={link} />
  </>;
}

function ListView({ works, q, page: requested }: { works: CatalogEntrySummary[]; q: string; page: string }) {
  const term = q.toLowerCase();
  const found = works.filter((anime) => `${anime.title} ${anime.originalTitle}`.toLowerCase().includes(term));
  const { items, page, pageCount } = paginate(found, requested, 30);
  return <>
    <div className="list-tools">
      <form className="admin-search" action="/admin" role="search">
        <input type="hidden" name="view" value="list" />
        <Search size={18} aria-hidden="true" />
        <input name="q" type="search" aria-label="등록한 작품 검색" placeholder={`등록한 작품 ${works.length}개에서 찾기`} maxLength={100} defaultValue={q} />
        <button className="button button-primary" type="submit">찾기</button>
      </form>
      <form action={refreshCatalog}><button className="button button-ghost" type="submit"><RefreshCw size={16} aria-hidden="true" /> 전체 새로고침</button></form>
    </div>
    <p className="form-help">화수와 포스터는 매일 새벽 4시에 자동으로 갱신돼요. 고친 제목은 갱신해도 바뀌지 않아요. 리뷰가 있는 작품은 지울 수 없어요.</p>
    <ul className="admin-results">{items.map((anime) => <CatalogRow key={`${anime.slug}-${anime.title}`} anime={anime} />)}</ul>
    {!items.length && <div className="empty-state"><p>찾는 작품이 없어요.</p></div>}
    <Pager page={page} hasNext={page < pageCount} label={`${page} / ${pageCount}`} link={(next) => adminLink({ view: 'list', q, page: String(next) })} />
  </>;
}

function SearchView({ q, candidates }: { q: string; candidates: AnilistCandidate[] | null }) {
  return <>
    <form className="admin-search" action="/admin" role="search">
      <Search size={18} aria-hidden="true" />
      <input name="q" type="search" aria-label="AniList 작품 검색" placeholder="작품 이름 (예: 나루토, naruto)" maxLength={100} defaultValue={q} />
      <button className="button button-primary" type="submit">AniList 검색</button>
    </form>
    {q && candidates?.length === 0 && <div className="empty-state"><p>“{q}”에 해당하는 작품이 없어요.</p></div>}
    <ul className="admin-results">
      {candidates?.map((item) => <li key={item.anilistId} className="admin-result">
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
  </>;
}
