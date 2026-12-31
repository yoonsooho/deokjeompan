import Link from 'next/link';

const tabs = [['/quiz', '작품 고르기'], ['/worldcups', '월드컵'], ['/tiers', '티어표'], ['/quiz/ranking', '덕력 랭킹']] as const;

export function QuizTabs({ current }: { current: (typeof tabs)[number][0] }) {
  return <nav className="tabs quiz-tabs" aria-label="덕력 테스트">
    {tabs.map(([href, label]) => <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}>{label}</Link>)}
  </nav>;
}
