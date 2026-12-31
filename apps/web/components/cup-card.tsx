import Link from 'next/link';
import { CupPicture } from './cup-picture';

export interface CupCardProps {
  href: string;
  title: string;
  /** "16강", "12개" 같은 짧은 설명 */
  info: string;
  maker: string;
  pictures: { name: string; src: string | null }[];
  spoiler?: boolean;
  hidden?: boolean;
}

/** 월드컵 목록과 티어표 목록의 카드 */
export function CupCard({ href, title, info, maker, pictures, spoiler, hidden }: CupCardProps) {
  return <li><Link className="cup-row" href={href}>
    <span className="cup-row-pictures">{spoiler
      ? <span className="cup-row-spoiler">스포일러가 있어서 사진을 가렸어요</span>
      : pictures.map(({ name, src }, index) => <span key={index} className="cup-row-picture"><CupPicture key={src} name={name} src={src} sizes="200px" /></span>)}</span>
    <div className="cup-row-text">
      <h2>{title}</h2>
      <span className="cup-row-meta"><span>{info}</span><span>{maker}</span>{hidden && <strong>가려짐</strong>}</span>
    </div>
  </Link></li>;
}
