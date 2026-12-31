import type { Metadata } from 'next';
import Link from 'next/link';
import { Flag, PenLine } from 'lucide-react';
import { notFound } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { TierBoard } from '../../../components/tier-board';
import { loginPath } from '../../../lib/return-path';
import { getTier, getViewer } from '../../../lib/session';
import { shareCard } from '../../../lib/site';
import { readTierLink, tierPath } from '../../../lib/tier';
import { isOfficial, photoPath } from '../../../lib/worldcup';
import { ReportButton } from '../../board/forms';
import { DeleteTier } from './delete-tier';
import { MissingTier } from './missing-tier';
import '../../board/board.css';
import '../../quiz/quiz.css';
import '../../worldcups/worldcups.css';
import '../tiers.css';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ tier?: string | string[]; row?: string | string[] }> };

const description = '좋아하는 순서대로 줄에 넣고 친구와 비교해 보세요. 가입하지 않아도 할 수 있어요.';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tier = await getTier((await params).id);
  // 가려진 티어표의 주제, 친구가 적은 줄 이름, 회원이 올린 사진은 미리보기에 넣지 않는다.
  if (!tier || tier === 'hidden' || tier.hidden) return { title: '티어표', robots: { index: false }, ...shareCard('티어표 | 덕점판', description) };
  return { title: tier.title, description, alternates: { canonical: tierPath(tier.id) }, ...shareCard(tier.title, description) };
}

export default async function TierPage({ params, searchParams }: Props) {
  const [tier, viewer, query] = await Promise.all([params.then(({ id }) => getTier(id)), getViewer(), searchParams]);
  if (!tier) notFound();
  if (tier === 'hidden') return <>
    <SessionHeader current="quiz" />
    <MissingTier title="관리자가 확인하고 가린 티어표예요." />
  </>;
  const path = tierPath(tier.id);
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main tier-main">
      <TierBoard key={tier.id} id={tier.id} title={tier.title} maker={isOfficial(tier.id) ? '덕점판이 만들었어요' : `${tier.nickname}님이 만들었어요`} spoiler={tier.spoiler} hidden={tier.hidden}
        entries={tier.items.map(({ id, name, photoId }) => ({ id, name, image: photoPath(photoId) }))}
        friend={readTierLink(query, tier.items.map(({ id }) => id))}>
        <div className="cup-tools">
          {tier.canEdit && <Link className="text-button" href={`${path}/edit`}><PenLine size={15} aria-hidden="true" /> 고치기</Link>}
          {tier.canDelete && <DeleteTier id={tier.id} mine={viewer?.nickname === tier.nickname} />}
          {tier.canReport && <ReportButton kind="tiers" id={tier.id} />}
          {!viewer && !isOfficial(tier.id) && <Link className="text-button" href={loginPath(path)}><Flag size={15} aria-hidden="true" /> 로그인하고 신고하기</Link>}
        </div>
      </TierBoard>
    </main>
  </>;
}
