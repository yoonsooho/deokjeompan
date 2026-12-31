import type { Metadata } from 'next';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { redirect } from 'next/navigation';
import type { WorldcupSummary } from '@cutlog/contracts';
import { CupPicture } from '../../components/cup-picture';
import { Duck } from '../../components/duck';
import { Pager } from '../../components/pager';
import { SessionHeader } from '../../components/session-header';
import { getWorldcups } from '../../lib/api';
import { loginPath } from '../../lib/return-path';
import { getMyWorldcups, getViewer } from '../../lib/session';
import { shareCard } from '../../lib/site';
import { cupSize, fighterImage, fighters, photoPath, userCupPath } from '../../lib/worldcup';
import { QuizTabs } from '../quiz/quiz-tabs';
import '../quiz/quiz.css';
import './worldcups.css';

const title = '이상형 월드컵';
const description = '둘 중 하나씩 골라 1등을 뽑거나, 티어표로 모두 줄 세워 친구와 비교해 보세요. 가입하지 않아도 할 수 있어요.';

export const metadata: Metadata = { title, description, alternates: { canonical: '/worldcups' }, ...shareCard(`${title} | 덕점판`, description) };

function first(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value[0] : value) ?? '';
}

const listPath = (mine: boolean, page = 1) => {
  const query = new URLSearchParams({ ...(mine && { view: 'mine' }), ...(page > 1 && { page: String(page) }) });
  return `/worldcups${query.size ? `?${query}` : ''}`;
};

interface CupCardProps {
  href: string;
  title: string;
  count: number;
  maker: string;
  pictures: { name: string; src: string | null }[];
  spoiler?: boolean;
  hidden?: boolean;
}

function CupCard({ href, title, count, maker, pictures, spoiler, hidden }: CupCardProps) {
  return <li><Link className="cup-row" href={href}>
    <span className="cup-row-pictures">{spoiler
      ? <span className="cup-row-spoiler">스포일러가 있어서 사진을 가렸어요</span>
      : pictures.map(({ name, src }, index) => <span key={index} className="cup-row-picture"><CupPicture key={src} name={name} src={src} sizes="200px" /></span>)}</span>
    <div className="cup-row-text">
      <h2>{title}</h2>
      <span className="cup-row-meta"><span>{cupSize(count)}강{count < cupSize(count) && ` · 후보 ${count}개`}</span><span>{maker}</span>{hidden && <strong>가려짐</strong>}</span>
    </div>
  </Link></li>;
}

const memberCard = (cup: WorldcupSummary): CupCardProps => ({
  href: userCupPath(cup.id), title: cup.title, count: cup.candidateCount, maker: cup.nickname, spoiler: cup.spoiler, hidden: cup.hidden,
  pictures: cup.preview.map(({ name, photoId }) => ({ name, src: photoPath(photoId) })),
});

export default async function Worldcups({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const mine = first(params.view) === 'mine';
  const requested = first(params.page) || '1';
  const [viewer, cups] = await Promise.all([getViewer(), mine ? getMyWorldcups(requested) : getWorldcups(requested)]);
  if (mine && (!viewer || !cups)) redirect(loginPath(listPath(true)));

  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main">
      <header className="quiz-heading cups-heading">
        <div><h1>월드컵</h1><p>{description}</p></div>
        <Link className="button button-primary" href="/worldcups/new"><Plus size={18} aria-hidden="true" /> 월드컵 만들기</Link>
      </header>
      <QuizTabs current="/worldcups" />
      {viewer && <nav className="cups-filter" aria-label="월드컵 고르기">
        <Link href={listPath(false)} aria-current={mine ? undefined : 'true'}>모두 보기</Link>
        <Link href={listPath(true)} aria-current={mine ? 'true' : undefined}>내가 만든 것</Link>
      </nav>}
      <ul className="cup-rows">
        {!mine && (cups?.page ?? 1) === 1 && <CupCard href="/quiz/worldcup" title="애니 최강자 월드컵" count={fighters.length} maker="덕점판이 만든 월드컵"
          pictures={fighters.slice(0, 2).map((fighter) => ({ name: fighter.name, src: fighterImage(fighter) }))} />}
        {cups?.items.map((cup) => <CupCard key={cup.id} {...memberCard(cup)} />)}
      </ul>
      {!cups?.items.length && <div className="empty-state cups-empty"><Duck />
        <p>{mine ? '아직 만든 월드컵이 없어요.' : '아직 회원이 만든 월드컵이 없어요. 첫 월드컵을 만들어 볼래요?'}</p></div>}
      {cups && <Pager page={cups.page} hasNext={cups.page < cups.pageCount} label={`${cups.page} / ${cups.pageCount}`} link={(page) => listPath(mine, page)} />}
    </main>
  </>;
}
