import Link from 'next/link';
import { Duck } from '../../../components/duck';
import { SessionHeader } from '../../../components/session-header';

/** 가려진 월드컵을 볼 수 없는 사람에게 보여주는 화면 */
export function HiddenCup() {
  return <>
    <SessionHeader current="quiz" />
    <main className="wrap fallback-main">
      <Duck mood="oops" />
      <h1>관리자가 확인하고 가린 월드컵이에요.</h1>
      <p>다른 월드컵을 골라 보세요.</p>
      <Link className="button button-primary" href="/worldcups">월드컵 목록 보기</Link>
    </main>
  </>;
}
