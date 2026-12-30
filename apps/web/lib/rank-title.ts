/** 덕력 점수에 따른 칭호. 골드 하나가 80점이다. */
const titles = [[1200, '전설의 덕왕'], [640, '덕력 만렙'], [320, '진성 덕후'], [160, '떠오르는 덕후'], [80, '골드 수집가'], [0, '새싹 덕후']] as const;

export function rankTitle(score: number) {
  return (titles.find(([needed]) => score >= needed) ?? titles[titles.length - 1])[1];
}
