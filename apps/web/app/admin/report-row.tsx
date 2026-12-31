'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import type { Report } from '@cutlog/contracts';
import { tierPath } from '../../lib/tier';
import { discussionPath, josa, userCupPath } from '../../lib/worldcup';
import { closeReport, hideReported } from './actions';
import { ask, tell } from '../../components/confirm';

const labels = { reviews: '리뷰', posts: '자유글', comments: '댓글', worldcups: '월드컵', tiers: '티어표' };

export function ReportRow({ report }: { report: Report }) {
  const [pending, startTransition] = useTransition();
  const label = labels[report.kind];
  // 월드컵과 티어표는 지우지 않고 가릴 수도 있다.
  const hideable = report.kind === 'worldcups' || report.kind === 'tiers' ? report.kind : null;
  const path = report.link.kind === 'tiers' ? tierPath(report.link.id) : report.kind === 'worldcups' ? userCupPath(report.id) : discussionPath({ kind: report.link.kind, id: report.link.id });
  const run = (work: () => Promise<string>) => startTransition(async () => {
    const error = await work();
    if (error) void tell(error);
  });
  async function close(remove: boolean) {
    if (remove && !await ask(`이 ${josa(label, '을', '를')} 지울까요?`, { body: '되돌릴 수 없어요.', ok: '지우기' })) return;
    run(() => closeReport(report.kind, report.id, remove));
  }
  return <li className="admin-result report-row">
    <strong>{report.nickname}님의 {label}</strong>
    {report.hidden && <em className="report-hidden">가려짐</em>}
    {/* 신고한 회원이 모두 탈퇴하면 가린 월드컵과 티어표만 신고 없이 남는다. */}
    <span> · {report.count > 0 ? `신고 ${report.count}번 · ${report.reasons.join(', ')}` : '남아 있는 신고는 없어요'}</span>
    <blockquote>{report.excerpt}</blockquote>
    <div className="report-actions">
      <Link className="button button-ghost" href={path}>{hideable ? `${label} 보기` : '원문 보기'}</Link>
      {hideable && <button type="button" className="button button-ghost" disabled={pending} onClick={() => run(() => hideReported(hideable, report.id, !report.hidden))}>{report.hidden ? '다시 보이기' : '가리기'}</button>}
      {!report.hidden && <button type="button" className="button button-ghost" disabled={pending} onClick={() => close(false)}>{hideable ? '신고 닫기' : '문제없음'}</button>}
      <button type="button" className="button button-primary" disabled={pending} onClick={() => close(true)}>{hideable ? '내용 지우기' : `${label} 지우기`}</button>
    </div>
  </li>;
}
