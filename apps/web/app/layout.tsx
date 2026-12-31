import type { Metadata } from 'next';
import { ConfirmHost } from '../components/confirm';
import { Footer } from '../components/site-shell';
import { shareCard, siteUrl } from '../lib/site';
import '@fontsource/jua/400.css';
import '@fontsource-variable/noto-sans-kr/index.css';
import './globals.css';

const title = '덕점판 | 애니 덕력 테스트';
const description = '그 애니, 진짜 봤어요? 5문제로 확인하고 친구에게 도전장을 보내 보세요. 가입하지 않아도 풀 수 있어요.';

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
  return <html lang="ko"><body>{children}<Footer /><ConfirmHost /></body></html>;
}
