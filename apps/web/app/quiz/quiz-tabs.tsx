import Link from 'next/link';

const tabs = [['/quiz', '작품 고르기'], ['/quiz/worldcup', '최강자 월드컵'], ['/quiz/ranking', '덕력 랭킹']] as const;

export function QuizTabs({ current }: { current: (typeof tabs)[number][0] }) {
  return <nav className="tabs" aria-label="덕력 테스트">
    {tabs.map(([href, label]) => <Link key={href} href={href} aria-current={href === current ? 'page' : undefined}>{label}</Link>)}
  </nav>;
}
