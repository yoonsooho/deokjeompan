import type { WorldcupCandidate, WorldcupSummary } from '@cutlog/contracts';

/**
 * 덕점판이 만든 월드컵과 티어표. DB가 아니라 여기에 있어서, 새 서버에 올려도 목록 맨 위에 늘 나온다.
 * 같은 주제가 월드컵과 티어표에 하나씩 나온다. 최강자는 덕력 테스트로 이어져서 따로 둔다. (strongest.ts)
 */

/** AniList 번호, 이름, 그림 파일, 작품 이름. 번호는 보낸 링크와 1등 선택에 쓰이므로 바꾸지 않는다. */
type Entry = [number: number, name: string, image: string, work?: string];

/** id는 duck-으로 시작한다. 웹이 이것을 보고 회원이 만든 것과 구별한다. */
const sets: { id: string; title: string; images: 'media/anime/cover' | 'character/large'; entries: Entry[] }[] = [
  {
    id: 'duck-movies', title: '인생 애니 영화', images: 'media/anime/cover',
    entries: [
      [199, '센과 치히로의 행방불명', 'large/bx199-sWefXJvXkDOb.jpg'],
      [21519, '너의 이름은.', 'large/bx21519-SUo3ZQuCbYhJ.png'],
      [431, '하울의 움직이는 성', 'large/bx431-o8Lj3XkjHm2k.jpg'],
      [523, '이웃집 토토로', 'large/bx523-fErBvxOHP7IX.jpg'],
      [20954, '목소리의 형태', 'large/bx20954-sYRfE5jQRtSB.jpg'],
      [164, '모노노케 히메', 'large/bx164-ySuGzCWVw2cL.jpg'],
      [142770, '스즈메의 문단속', 'large/bx142770-dDaDIRnsv5jN.jpg'],
      [106286, '날씨의 아이', 'large/bx106286-5COcpd0J9VbL.png'],
      [112151, '극장판 귀멸의 칼날: 무한열차편', 'large/bx112151-1qlQwPB1RrJe.png'],
      [128207, '더 퍼스트 슬램덩크', 'large/bx128207-SWpfVJMRfQ9X.jpg'],
      [512, '마녀 배달부 키키', 'large/bx512-UwP8X4BR8YoM.png'],
      [2236, '시간을 달리는 소녀', 'large/bx2236-tH5fWFkHyVGg.png'],
      [5681, '썸머 워즈', 'large/bx5681-3DmxUVn3grD0.jpg'],
      [12355, '늑대아이', 'large/bx12355-wNsvhEsXEgrH.png'],
      [174788, '룩백', 'large/bx174788-9LsUnn0oEppv.jpg'],
      [513, '천공의 성 라퓨타', 'large/bx513-yM7Dlt65N4Rl.jpg'],
    ],
  },
  {
    id: 'duck-touching', title: '가장 감동적인 애니', images: 'media/anime/cover',
    entries: [
      [21827, '바이올렛 에버가든', 'large/bx21827-ubzq619ZA2E9.png'],
      [4181, '클라나드 애프터 스토리', 'large/bx4181-zUKE7BZC62OF.png'],
      [9989, '그날 본 꽃의 이름', 'large/bx9989-hImMg6kCMm6I.jpg'],
      [20665, '4월은 너의 거짓말', 'large/bx20665-TLgkL8T8IRFd.png'],
      [6547, '엔젤 비츠!', 'large/bx6547-SYexAn5aFyss.png'],
      [154587, '장송의 프리렌', 'large/bx154587-qQTzQnEJJ3oB.jpg'],
      [4081, '나츠메 우인장', 'large/bx4081-xi08naD69tjr.jpg'],
      [105334, '후르츠 바스켓', 'large/bx105334-AZwEdMu4KFtV.jpg'],
      [97986, '메이드 인 어비스', 'large/bx97986-TQ7dCgbS3y5s.jpg'],
      [578, '반딧불이의 묘', 'large/bx578-vU6XcOlb1XFU.jpg'],
      [20464, '하이큐!!', 'large/bx20464-ooZUyBe4ptp9.png'],
      [5114, '강철의 연금술사', 'large/bx5114-nSWCgQlmOMtj.jpg'],
      [99426, '우주보다 먼 곳', 'large/bx99426-ti5BL69Ip3kZ.png'],
      [21366, '3월의 라이온', 'large/bx21366-0wrYK0kjKeFn.jpg'],
      [99750, '너의 췌장을 먹고 싶어', 'large/bx99750-pNyly9d3MEgV.jpg'],
      [114535, '불멸의 그대에게', 'large/bx114535-y3NnjexcqKG1.jpg'],
    ],
  },
  {
    id: 'duck-funny', title: '가장 웃긴 애니', images: 'media/anime/cover',
    entries: [
      [918, '은혼', 'large/bx918-iOaeBVUn4uK7.jpg'],
      [966, '짱구는 못말려', 'medium/b966-QUCdKAk4ls9J.jpg'],
      [10165, '일상', 'large/bx10165-tw8Cz7K9tfVJ.png'],
      [21202, '이 멋진 세계에 축복을!', 'large/bx21202-mPOr80AEjUcZ.png'],
      [98034, '사이키 쿠스오의 재난', 'large/nx98034-1eQ4F7SKxVas.jpg'],
      [11843, '남고생의 일상', 'large/bx11843-ui2jBcuQUqnl.jpg'],
      [140960, '스파이 패밀리', 'large/bx140960-Kb6R5nYQfjmP.jpg'],
      [125367, '카구야 님은 고백받고 싶어', 'large/bx125367-1yuq9NFcQuLI.png'],
      [21595, '사카모토입니다만?', 'large/bx21595-vQ658r2Roe1g.jpg'],
      [130003, '봇치 더 록!', 'large/bx130003-HTDmeL4RGeJ4.png'],
      [21087, '원펀맨', 'large/bx21087-B5DHjqZ3kW4b.jpg'],
      [66, '아즈망가 대왕', 'large/bx66-ZqYQWl6LsfeI.png'],
      [151801, '마슐', 'large/bx151801-XxVf22Le6C8o.png'],
      [171018, '단다단', 'large/bx171018-60q1B6GK2Ghb.jpg'],
      [245, 'GTO', 'large/bx245-NcQAyTipUMeO.jpg'],
      [1887, '러키☆스타', 'large/bx1887-P36Pucd4qKji.png'],
    ],
  },
  {
    id: 'duck-mascots', title: '가장 귀여운 마스코트', images: 'character/large',
    entries: [
      [3891, '피카츄', 'b3891-edgrZOgCJ9do.jpg', '포켓몬스터'],
      [269, '토토로', 'b269-sbPL4w1ygjSe.jpg', '이웃집 토토로'],
      [309, '쵸파', 'b309-H64NhbJ2ywIQ.jpg', '원피스'],
      [170266, '포치타', 'b170266-bBXPkNJnd3mg.png', '체인소 맨'],
      [4304, '도라에몽', 'b4304-4eXX8C1O4Pda.png', '도라에몽'],
      [13784, '야옹 선생', '13784.jpg', '나츠메 우인장'],
      [2651, '사다하루', 'n2651-e8BTqVZl8lK2.jpg', '은혼'],
      [4019, '햄토리', 'b4019-1iAbgKRfEfAG.png', '방가방가 햄토리'],
      [1245, '케로로', 'b1245-FpkLA2JEhOdi.png', '개구리 중사 케로로'],
      [4950, '아구몬', 'b4950-7ABdx6j3jmdE.png', '디지몬 어드벤처'],
      [2897, '케로', 'b2897-Ckmv1Y2i9hZZ.jpg', '카드캡터 체리'],
      [5188, '해피', 'b5188-1jTaic3aJ7Ds.jpg', '페어리 테일'],
      [6752, '캘시퍼', 'b6752-T8tNirdJJ8rw.jpg', '하울의 움직이는 성'],
      [122445, '나나치', 'b122445-5uDu8wMy8Jxi.png', '메이드 인 어비스'],
      [120654, '춈스케', 'b120654-9yWTm8QyQy0O.jpg', '이 멋진 세계에 축복을!'],
      [2074, '모코나', 'b2074-aq4JY9l74daJ.jpg', 'xxxHOLiC'],
    ],
  },
  {
    id: 'duck-roommates', title: '룸메이트 하고 싶은 캐릭터', images: 'character/large',
    entries: [
      [672, '사카타 긴토키', 'b672-cP5VPriN67xJ.png', '은혼'],
      [138101, '로이드 포저', 'b138101-7NCB0Md8zA6G.png', '스파이 패밀리'],
      [257562, '고토 히토리', 'b257562-Ru35NYPfsqhY.png', '봇치 더 록!'],
      [129133, '렌고쿠 쿄쥬로', 'b129133-VlTPowwt68rJ.png', '귀멸의 칼날'],
      [64769, '히나타 쇼요', 'b64769-WoWlCMLLgJ14.png', '하이큐!!'],
      [126824, '마오마오', 'b126824-MqsCncTO1qpv.png', '약사의 혼잣말'],
      [13783, '나츠메 타카시', 'b13783-FvmhRaCOKzKQ.png', '나츠메 우인장'],
      [2951, '신짱구', 'b2951-Bs571jmT5Xym.png', '짱구는 못말려'],
      [90107, '사이키 쿠스오', 'b90107-ZULW5HlPX1uU.png', '사이키 쿠스오의 재난'],
      [207, '혼다 토오루', 'b207-RQ4EUdTD0K62.png', '후르츠 바스켓'],
      [2030, '츠키노 우사기', 'b2030-GQvVYPEYkXCy.jpg', '미소녀 전사 세일러 문'],
      [1742, '에도가와 코난', 'b1742-NiV278NBFOvZ.png', '명탐정 코난'],
      [71, 'L', 'b71-1W4panC53vfs.png', '데스노트'],
      [507, '하울', 'b507-g9yz1GTLtPla.jpg', '하울의 움직이는 성'],
      [127292, '마르실', 'b127292-MAWgxbS0Cbrs.png', '던전밥'],
      [305, '상디', 'b305-6lisPmHtCnLT.png', '원피스'],
    ],
  },
];

export type OfficialCup = WorldcupSummary & { candidates: WorldcupCandidate[] };

const build = (kind: '월드컵' | '티어표'): OfficialCup[] => sets.map(({ id, title, images, entries }) => {
  const candidates = entries.map(([number, name, image, work]) =>
    ({ id: String(number), name, photoId: `https://s4.anilist.co/file/anilistcdn/${images}/${image}`, ...(work && { work }) }));
  return {
    id, title: `${title} ${kind}`, nickname: '덕점판', size: 16, candidateCount: candidates.length,
    spoiler: false, createdAt: '', hidden: false, preview: candidates.slice(0, 2), candidates,
  };
});

export const officialCups = build('월드컵');
export const officialTiers = build('티어표');

export const findOfficial = (list: OfficialCup[], id: string): OfficialCup | null => list.find((cup) => cup.id === id) ?? null;
export const summaryOf = ({ candidates: _, ...summary }: OfficialCup): WorldcupSummary => summary;
