/** 왼쪽 모양의 주소에서는 오른쪽으로 간다. 앞에 있는 것을 먼저 본다. */
const parents: [RegExp, string][] = [
  [/^(\/anime\/[^/]+)\/(episodes\/[^/]+|quiz)$/, '$1'],
  [/^(\/board\/[^/]+\/[^/]+)\/edit$/, '$1'],
  [/^(\/(?:worldcups|tiers)\/[^/]+)\/(edit|results)$/, '$1'],
  [/^(\/quiz\/worldcup)\/results$/, '$1'],
  [/^\/quiz\/worldcup$/, '/worldcups'],
  [/^\/(worldcups|tiers|board)\/.+$/, '/$1'],
  [/^\/(quiz\/.+|worldcups|tiers)$/, '/quiz'],
  [/^\/users\/.+$/, '/board'],
  [/^\/admin\/.+$/, '/admin'],
  [/^\/admin$/, '/me'],
];

/** 덕점판에서 앞서 본 화면이 없을 때 뒤로 가기 버튼이 갈 곳. 홈이면 null */
export function backPath(pathname: string): string | null {
  if (pathname === '/') return null;
  const found = parents.find(([shape]) => shape.test(pathname));
  return found ? pathname.replace(...found) : '/';
}
