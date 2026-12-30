import type { Metadata } from 'next';
import { Footer } from '../components/site-shell';
import { shareCard, siteUrl } from '../lib/site';
import '@fontsource/jua/400.css';
import '@fontsource-variable/noto-sans-kr/index.css';
import './globals.css';

const title = '덕점판 | 애니 감상과 회차별 평점';
const description = '보고 온 애니에 평점을 남기고, 회차별로 다른 시청자의 감상을 읽어보세요.';

// 서버 환경변수(SITE_URL)를 요청 때 읽어야 해서 함수로 만든다.
export function generateMetadata(): Metadata {
  return {
    // canonical처럼 전체 주소가 필요한 값을 '/anime/...'처럼 짧게 쓸 수 있게 기준 주소를 정한다.
    metadataBase: new URL(siteUrl()),
    title: { default: title, template: '%s | 덕점판' },
    description,
    ...shareCard(title, description),
    icons: { icon: '/mark.svg', apple: '/icon-180.png' },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}<Footer /></body></html>;
}
