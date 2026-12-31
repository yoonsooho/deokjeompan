import Link from 'next/link';
import { Duck } from '../../../components/duck';
import { Header } from '../../../components/site-shell';

export default function WorldcupNotFound() {
  return <>
    <Header current="quiz" />
    <main className="wrap fallback-main">
      <Duck mood="oops" />
      <h1>지워졌거나 없는 월드컵이에요.</h1>
      <p>다른 월드컵을 골라 보세요.</p>
      <Link className="button button-primary" href="/worldcups">월드컵 목록 보기</Link>
    </main>
  </>;
}
