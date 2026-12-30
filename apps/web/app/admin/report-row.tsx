'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import type { Report } from '@cutlog/contracts';
import { closeReport } from './actions';

const labels = { reviews: '리뷰', posts: '자유글', comments: '댓글' };

export function ReportRow({ report }: { report: Report }) {
  const [pending, startTransition] = useTransition();
  const label = labels[report.kind];
  function close(remove: boolean) {
    if (remove && !window.confirm(`이 ${label}을 지울까요? 되돌릴 수 없어요.`)) return;
    startTransition(async () => {
      const error = await closeReport(report.kind, report.id, remove);
      if (error) window.alert(error);
    });
  }
  return <li className="admin-result report-row">
    <strong>{report.nickname}님의 {label}</strong>
    <span> · 신고 {report.count}번 · {report.reasons.join(', ')}</span>
    <blockquote>{report.excerpt}</blockquote>
    <div className="report-actions">
      <Link className="button button-ghost" href={`/board/${report.link.kind}/${report.link.id}`}>원문 보기</Link>
      <button type="button" className="button button-ghost" disabled={pending} onClick={() => close(false)}>문제없음</button>
      <button type="button" className="button button-primary" disabled={pending} onClick={() => close(true)}>{label} 지우기</button>
    </div>
  </li>;
}
