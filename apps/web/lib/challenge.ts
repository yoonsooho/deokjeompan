/** 친구가 보낸 도전 링크의 점수(?score=4). 0부터 문제 수까지의 숫자가 아니면 null */
export function challengeScore(value: unknown, total = 5): number | null {
  return typeof value === 'string' && /^\d$/.test(value) && Number(value) <= total ? Number(value) : null;
}

/** 내 점수를 담은 도전 링크 */
export const challengePath = (slug: string, score: number) => `/anime/${encodeURIComponent(slug)}/quiz?score=${score}`;

/** 친구 점수와 견준 한마디 */
export function challengeResult(mine: number, friend: number) {
  if (mine > friend) return `친구를 ${mine - friend}개 차이로 이겼어요!`;
  if (mine < friend) return `친구가 ${friend - mine}개 더 맞혔어요. 다시 도전해 볼까요?`;
  return '친구와 비겼어요!';
}
