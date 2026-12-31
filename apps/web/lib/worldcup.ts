import type { CommentKind } from '@cutlog/contracts';

/** 최강자 월드컵: 후보, 대진, 고르기. 덕력과 뱃지에는 쓰지 않는다. */

export interface Fighter {
  /** 결과 링크(?pick=)에 담는 이름표. 이미 보낸 링크가 깨지지 않게 바꾸지 않는다. */
  id: string;
  name: string;
  work: string;
  /** 사이트에 있으면 덕력 테스트를 연결한다. */
  slug: string;
  /** AniList에 있는 캐릭터 그림의 파일 이름. 사이트에 작품이 없어도 나와야 해서 여기에 적는다. */
  image: string;
}

export const fighters: Fighter[] = [
  { id: 'saitama', name: '사이타마', work: '원펀맨', slug: 'one-punch-man', image: 'b73935-ON5d0mAcrItd.jpg' },
  { id: 'luffy', name: '루피', work: '원피스', slug: 'one-piece', image: 'b40-MNypXsxSRb1R.png' },
  { id: 'naruto', name: '나루토', work: '나루토', slug: 'naruto', image: 'b17-phjcWCkRuIhu.png' },
  { id: 'gojo', name: '고죠 사토루', work: '주술회전', slug: 'jujutsu-kaisen', image: 'b127691-9zqh1xpIubn7.png' },
  { id: 'tanjiro', name: '카마도 탄지로', work: '귀멸의 칼날', slug: 'kimetsu-no-yaiba', image: 'b126071-BTNEc1nRIv68.png' },
  { id: 'levi', name: '리바이', work: '진격의 거인', slug: 'shingeki-no-kyojin', image: 'b45627-CR68RyZmddGG.png' },
  { id: 'all-might', name: '올마이트', work: '나의 히어로 아카데미아', slug: 'boku-no-hero-academia', image: 'b89224-K6KEuQAuYKzq.jpg' },
  { id: 'edward', name: '에드워드 엘릭', work: '강철의 연금술사', slug: 'hagane-no-renkinjutsushi-fullmetal-alchemist', image: 'b11-TA5Nuk7EDUZG.jpg' },
  { id: 'denji', name: '덴지', work: '체인소 맨', slug: 'chainsaw-man', image: 'b130102-FO1VHNnEnLlB.png' },
  { id: 'yor', name: '요르 포저', work: '스파이 패밀리', slug: 'spy-family', image: 'b138102-ZOAu9jI2d5ke.png' },
  { id: 'jinwoo', name: '성진우', work: '나 혼자만 레벨업', slug: 'ore-dake-level-up-na-ken', image: 'b129928-BCEjVaP0AQSw.png' },
  { id: 'gon', name: '곤', work: '헌터×헌터', slug: 'hunter-hunter-2011', image: 'b30-lyFExKyDhefc.jpg' },
  { id: 'frieren', name: '프리렌', work: '장송의 프리렌', slug: 'frieren', image: 'b176754-PCnpqIOkjhFk.png' },
  { id: 'mob', name: '모브', work: '모브사이코 100', slug: 'mob-psycho-100-ii', image: 'b89616-dXmdOc7L6SDi.png' },
  { id: 'megumin', name: '메구밍', work: '이 멋진 세계에 축복을!', slug: 'kono-subarashii-sekai-ni-shukufuku-wo', image: 'b89361-tq8PQQ4MmF0M.png' },
  { id: 'light', name: '야가미 라이토', work: '데스노트', slug: 'death-note', image: 'b80-26EhwSsSqQ50.png' },
];

/** 링크의 ?pick= 값. 목록에 있는 이름표가 아니면 null */
export function pickedFighter(value: unknown): Fighter | null {
  return fighters.find((fighter) => fighter.id === value) ?? null;
}

export const fighterImage = ({ image }: Fighter) => `https://s4.anilist.co/file/anilistcdn/character/large/${image}`;

/** 최강자 월드컵의 선택과 댓글을 저장할 때 쓰는 id */
export const strongestId = 'strongest';

export const worldcupPath = (id: string) => `/quiz/worldcup?pick=${id}`;

export function shuffle<T>(items: readonly T[], random = Math.random): T[] {
  const result = [...items];
  for (let last = result.length - 1; last > 0; last--) {
    const other = Math.floor(random() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}

export interface Cup<T> {
  /** 이번 라운드에 남은 후보. 앞에서부터 둘씩 겨룬다. */
  round: T[];
  /** 이번 라운드에서 이긴 후보 */
  winners: T[];
}

export const startCup = <T>(entries: T[]): Cup<T> => ({ round: entries, winners: [] });

/** 지금 겨루는 둘. 끝났으면 null */
export function currentMatch<T>({ round, winners }: Cup<T>): [T, T] | null {
  return round.length > 1 ? [round[winners.length * 2], round[winners.length * 2 + 1]] : null;
}

/** 왼쪽(0)이나 오른쪽(1)을 고른 다음 상태. 라운드가 끝나면 이긴 후보끼리 다시 겨룬다. */
export function choose<T>(cup: Cup<T>, side: 0 | 1): Cup<T> {
  const match = currentMatch(cup);
  if (!match) return cup;
  const winners = [...cup.winners, match[side]];
  return winners.length * 2 === cup.round.length ? startCup(winners) : { ...cup, winners };
}

/** "16강 2/8", 마지막은 "결승" */
export function matchLabel({ round, winners }: Cup<unknown>) {
  return round.length === 2 ? '결승' : `${round.length}강 ${winners.length + 1}/${round.length / 2}`;
}

/** 받침에 맞는 조사를 붙인다. josa('사이타마', '이', '가') → '사이타마가' */
export function josa(word: string, withFinal: string, withoutFinal: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (code >= 0 && code < 11172 && code % 28 > 0 ? withFinal : withoutFinal);
}

/** 그림이 없을 때 대신 보여주는 이름 첫 글자. 이모지도 반으로 잘리지 않게 한 글자로 센다. */
export const firstLetter = (name: string) => Array.from(name.trim())[0] ?? '?';

/** 회원이 올린 사진의 주소. 사진이 없으면 null */
export const photoPath = (photoId: string | null) => photoId && `/worldcup-photos/${encodeURIComponent(photoId)}`;

/** 회원이 만든 월드컵의 주소. pick은 내가 뽑은 후보의 이름표다. */
export const userCupPath = (id: string, pick?: string) =>
  `/worldcups/${encodeURIComponent(id)}${pick ? `?${new URLSearchParams({ pick })}` : ''}`;

/** 모두의 1등과 댓글을 보는 화면. 회원이 만든 월드컵의 id나 strongestId를 받는다. */
export const cupResultsPath = (id: string) => id === strongestId ? '/quiz/worldcup/results' : `${userCupPath(id)}/results`;

/** 댓글이 달린 화면의 주소 */
export const discussionPath = ({ kind, id }: { kind: CommentKind; id: string }) => kind === 'worldcups' ? cupResultsPath(id) : `/board/${kind}/${id}`;
