import Link from 'next/link';

export function Pager({ page, hasNext, label, link }: { page: number; hasNext: boolean; label: string; link: (page: number) => string }) {
  if (page === 1 && !hasNext) return null;
  return <nav className="pager" aria-label="페이지">
    {page > 1 ? <Link className="button button-ghost" href={link(page - 1)}>이전</Link> : <span />}
    <span>{label}</span>
    {hasNext ? <Link className="button button-ghost" href={link(page + 1)}>다음</Link> : <span />}
  </nav>;
}

/** 목록을 한 화면 분량으로 나눈다. 주소의 page 값이 이상하면 가장 가까운 페이지로 맞춘다. */
export function paginate<T>(items: T[], value: string, size: number) {
  const pageCount = Math.max(1, Math.ceil(items.length / size));
  const page = Math.min(pageCount, Math.max(1, Math.trunc(Number(value)) || 1));
  return { page, pageCount, items: items.slice((page - 1) * size, page * size) };
}
