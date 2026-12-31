import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { TierSummary } from '@cutlog/contracts';
import { CupCard, type CupCardProps } from '../../components/cup-card';
import { Duck } from '../../components/duck';
import { Pager } from '../../components/pager';
import { SessionHeader } from '../../components/session-header';
import { getOfficialTiers, getTiers } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { getMyTiers, getViewer } from '../../lib/session';
import { shareCard } from '../../lib/site';
import { itemLabel, tierPath } from '../../lib/tier';
import { fighterImage, fighters, isOfficial, photoPath, strongestId } from '../../lib/worldcup';
import { QuizTabs } from '../quiz/quiz-tabs';
import '../quiz/quiz.css';
import '../worldcups/worldcups.css';

const title = '티어표';
const description = '좋아하는 순서대로 줄에 넣고 친구와 비교해 보세요. 가입하지 않아도 할 수 있어요.';

export const metadata: Metadata = { title, description, alternates: { canonical: '/tiers' }, ...shareCard(`${title} | 덕점판`, description) };

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

const listPath = (mine: boolean, page = 1) => {
  const query = new URLSearchParams({ ...(mine && { view: 'mine' }), ...(page > 1 && { page: String(page) }) });
  return `/tiers${query.size ? `?${query}` : ''}`;
};

const memberCard = (tier: TierSummary): CupCardProps => ({
  href: tierPath(tier.id), title: tier.title, info: `${tier.itemCount}개`, maker: isOfficial(tier.id) ? '덕점판이 만든 티어표' : tier.nickname, spoiler: tier.spoiler, hidden: tier.hidden,
  pictures: tier.preview.map(({ name, photoId }, index) => ({ name: itemLabel(name, index), src: photoPath(photoId) })),
});

export default async function Tiers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const mine = first(params.view) === 'mine';
  const requested = first(params.page) || '1';
  const [viewer, official, tiers] = await Promise.all([getViewer(), mine ? null : getOfficialTiers(), mine ? getMyTiers(requested) : getTiers(requested)]);
  if (mine && (!viewer || !tiers)) redirect(loginPath(listPath(true)));

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading cups-heading">
        <div><h1>티어표</h1><p>{description}</p></div>
        <Link className="button button-primary" href="/tiers/new"><Plus size={18} aria-hidden="true" /> 새 티어표 만들기</Link>
      </header>
      <QuizTabs current="/tiers" />
      {viewer && <nav className="cups-filter" aria-label="티어표 고르기">
        <Link href={listPath(false)} aria-current={mine ? undefined : 'true'}>모두 보기</Link>
        <Link href={listPath(true)} aria-current={mine ? 'true' : undefined}>내가 만든 것</Link>
      </nav>}
      <ul className="cup-rows">
        {!mine && (tiers?.page ?? 1) === 1 && <CupCard href={tierPath(strongestId)} title="애니 최강자 티어표" info={`${fighters.length}개`} maker="덕점판이 만든 티어표"
          pictures={fighters.slice(0, 2).map((fighter) => ({ name: fighter.name, src: fighterImage(fighter) }))} />}
        {(tiers?.page ?? 1) === 1 && official?.map((tier) => <CupCard key={tier.id} {...memberCard(tier)} />)}
        {tiers?.items.map((tier) => <CupCard key={tier.id} {...memberCard(tier)} />)}
      </ul>
      {!tiers?.items.length && <div className="empty-state cups-empty"><Duck />
        <p>{mine ? '아직 만든 티어표가 없어요.' : '아직 회원이 만든 티어표가 없어요. 첫 티어표를 만들어 볼래요?'}</p></div>}
      {tiers && <Pager page={tiers.page} hasNext={tiers.page < tiers.pageCount} label={`${tiers.page} / ${tiers.pageCount}`} link={(page) => listPath(mine, page)} />}
    </main>
  </>;
}
