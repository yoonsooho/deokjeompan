import type { Metadata } from 'next';
import Link from 'next/link';
import { Flag, MessageCircle, PenLine } from 'lucide-react';
import { notFound } from 'next/navigation';
import { SessionHeader } from '../../../components/session-header';
import { loginPath } from '../../../lib/return-path';
import { getViewer, getWorldcup, getWorldcupResults } from '../../../lib/session';
import { shareCard } from '../../../lib/site';
import { cupResultsPath, isOfficial, userCupPath } from '../../../lib/worldcup';
import { ReportButton } from '../../board/forms';
import { CupPlay } from './cup-play';
import { DeleteCup } from './delete-cup';
import { HiddenCup } from './hidden-cup';
import '../../board/board.css';
import '../../quiz/quiz.css';
import '../worldcups.css';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ pick?: string | string[] }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const cup = await getWorldcup(id);
  // 가려진 월드컵은 주제도 새지 않게 한다.
  if (!cup || cup === 'hidden' || cup.hidden) return { title: '월드컵', robots: { index: false }, ...shareCard('월드컵 | 덕점판', '덕점판에서 월드컵을 해 보세요.') };
  const description = `후보 ${cup.candidateCount}개 중에서 하나만 골라 봐요. 가입하지 않아도 할 수 있어요.`;
  // 회원이 올린 사진은 미리보기에 쓰지 않고 덕점판 기본 그림만 쓴다.
  return { title: cup.title, description, alternates: { canonical: userCupPath(cup.id) }, ...shareCard(cup.title, description) };
}

export default async function WorldcupPlayPage({ params, searchParams }: Props) {
  const { id } = await params;
  const [cup, results, viewer, { pick }] = await Promise.all([getWorldcup(id), getWorldcupResults(id), getViewer(), searchParams]);
  if (!cup) notFound();
  if (cup === 'hidden') return <HiddenCup />;

  const path = userCupPath(cup.id);
  const mine = viewer?.nickname === cup.nickname;
  // 없어진 후보를 뽑은 링크는 친구 안내만 빼고 연다.
  const friend = cup.candidates.find((candidate) => candidate.id === pick) ?? null;
  // 처음 온 사람에게는 남들의 결과를 먼저 권하지 않는다. canDelete는 만든 사람과 관리자고, 덕점판이 만든 것은 관리자도 지우지 못해 따로 본다.
  const seen = cup.canDelete || (viewer && viewer.openReports !== null) || (results && results !== 'hidden' && results.myPick);
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap quiz-main cup-play">
      <CupPlay key={cup.id} cup={cup} friend={friend}>
        {cup.hidden && <p className="cup-hidden">관리자가 확인하고 가린 월드컵이에요. {mine ? '나와 관리자만 볼 수 있어요. 지울 수는 있지만 고칠 수는 없어요.' : '만든 사람과 관리자만 볼 수 있어요.'}</p>}
        <div className="cup-tools">
          {seen && <Link className="text-button" href={cupResultsPath(cup.id)}><MessageCircle size={15} aria-hidden="true" /> 결과와 댓글 보기</Link>}
          {cup.canEdit && <Link className="text-button" href={`${path}/edit`}><PenLine size={15} aria-hidden="true" /> 고치기</Link>}
          {cup.canDelete && <DeleteCup id={cup.id} mine={mine} />}
          {cup.canReport && <ReportButton kind="worldcups" id={cup.id} />}
          {!viewer && !isOfficial(cup.id) && <Link className="text-button" href={loginPath(path)}><Flag size={15} aria-hidden="true" /> 로그인하고 신고하기</Link>}
        </div>
      </CupPlay>
    </main>
  </>;
}
