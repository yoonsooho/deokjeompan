export interface ScoreSummary {
  average: number | null;
  count: number;
}

export interface AnimeCard extends ScoreSummary {
  slug: string;
  title: string;
  originalTitle: string;
  year: number;
  genres: string[];
  episodeCount: number;
  cover: string;
  /** 퀴즈가 있는 작품만 퀴즈를 풀어야 리뷰를 쓸 수 있다. */
  hasQuiz: boolean;
}

export interface Review {
  id: string;
  nickname: string;
  rating: number;
  comment: string;
  spoiler: boolean;
  sample: boolean;
  updatedAt: string;
  badge: AnimeBadge | null;
  commentCount: number;
  likeCount: number;
}

/** 내가 이 작품(또는 회차)에 남긴 리뷰. 아직 없으면 null */
export interface MyReview {
  review: Review | null;
}

export interface LatestReview extends Review {
  animeSlug: string;
  animeTitle: string;
  episode: number;
}

export interface AnimeDetail extends AnimeCard {
  description: string;
  episodes: EpisodeSummary[];
  reviews: Review[];
}

/** 전체 회차 화면: 작품 하나와 그 작품의 회차별 평점 */
export interface AnimeEpisodes extends AnimeCard {
  episodes: EpisodeSummary[];
}

export interface EpisodeSummary extends ScoreSummary {
  number: number;
}

export interface EpisodeDetail extends EpisodeSummary {
  anime: AnimeCard;
  reviews: Review[];
}

export interface QuizOption {
  id: string;
  label: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: QuizOption[];
}

export interface Account {
  id: string;
  username: string;
  nickname: string;
}

export interface SignupOptions {
  /** 가입할 때 이메일 인증번호가 필요한지 */
  emailRequired: boolean;
}

export interface BackupStatus {
  /** 매일 자동 백업이 켜져 있는지 */
  daily: boolean;
  /** 지금 DB의 크기. 실제 백업 파일은 보통 이보다 작다. */
  sizeBytes: number;
  /** 되살릴 수 있는 가장 큰 파일 */
  maxBytes: number;
}

export interface AccountSession {
  account: Account;
  token: string;
  expiresAt: number;
}

export type BadgeTier = 'participant' | 'bronze' | 'silver' | 'gold';

export interface AnimeBadge {
  tier: BadgeTier;
  score: number;
  total: number;
}

export interface EarnedBadge extends AnimeBadge {
  animeSlug: string;
  animeTitle: string;
  cover: string;
  earnedAt: string;
}

export interface AnimeQuiz {
  quizVersion: string;
  anime: Pick<AnimeCard, 'slug' | 'title' | 'cover'>;
  questions: QuizQuestion[];
  bestBadge: AnimeBadge | null;
}

export interface QuizChoice {
  questionId: string;
  optionId: string;
}

export interface QuizFeedback extends QuizChoice {
  correctOptionId: string;
}

export interface QuizResult {
  /** 로그인하지 않고 풀었으면 false. 뱃지가 저장되지 않는다. */
  saved: boolean;
  badge: AnimeBadge;
  bestBadge: AnimeBadge;
  feedback: QuizFeedback[];
}

/** 관리자 페이지에서 AniList 검색 결과로 보여주는 후보 작품 */
export interface AnilistCandidate {
  anilistId: number;
  title: string;
  originalTitle: string;
  year: number | null;
  format: string | null;
  episodeCount: number;
  cover: string;
  /** 이미 덕점판에 있는 작품이면 그 slug */
  importedSlug: string | null;
}

export type AnimeSeason = 'WINTER' | 'SPRING' | 'SUMMER' | 'FALL';

/** 시즌별 또는 전체 인기순으로 훑어보는 AniList 목록 (한 페이지 50개) */
export interface AnilistBrowse {
  items: AnilistCandidate[];
  page: number;
  hasNext: boolean;
}

export interface BulkImportResult {
  added: number;
  /** 이미 있던 작품 수 */
  existing: number;
  /** 방영 연도가 없는 등 가져올 수 없던 작품 수 */
  skipped: number;
}

/** 관리자 화면의 등록한 작품 */
export interface CatalogEntrySummary {
  slug: string;
  title: string;
  originalTitle: string;
  year: number;
  episodeCount: number;
  cover: string;
  /** 처음부터 있던 작품이면 seed, 관리자가 가져왔으면 anilist */
  source: 'seed' | 'anilist';
  hasQuiz: boolean;
  /** 회원이 추가한 작품이면 그 닉네임 */
  addedBy: string | null;
  reviewCount: number;
  /** AniList에서 가져왔고 아직 리뷰가 없는 작품만 지울 수 있다. */
  canDelete: boolean;
}

export interface CatalogRefreshResult {
  updated: number;
}

/** 게시판 글 종류. 주소에서는 /board/reviews/:id, /board/posts/:id 로 쓴다. */
export type BoardKind = 'reviews' | 'posts';

/** 댓글이 달리는 곳. 월드컵의 댓글은 게시판 목록에 나오지 않는다 */
export type CommentKind = BoardKind | 'worldcups';

export interface BoardReview extends LatestReview {
  kind: 'reviews';
}

export interface BoardPost {
  kind: 'posts';
  id: string;
  nickname: string;
  title: string;
  body: string;
  createdAt: string;
  /** 수정한 적이 없으면 null */
  editedAt: string | null;
  commentCount: number;
  likeCount: number;
}

export type BoardItem = BoardReview | BoardPost;

export interface BoardPage {
  items: BoardItem[];
  total: number;
  page: number;
  pageCount: number;
}

export interface BoardComment {
  id: string;
  nickname: string;
  body: string;
  createdAt: string;
  canDelete: boolean;
  /** 답글이 남아 있어서 자리만 남긴 삭제된 댓글 */
  deleted: boolean;
  /** 답글은 한 단계만 있다. 답글에 단 답글도 같은 목록에 들어온다. */
  replies: BoardComment[];
}

export interface BoardDetail {
  item: BoardItem;
  comments: BoardComment[];
  /** 내가 좋아요를 눌렀으면 true */
  liked: boolean;
  /** 내가 쓴 자유게시판 글이면 true */
  canEdit: boolean;
  /** 내가 쓴 글이거나 관리자면 true (리뷰는 작품 화면에서 지운다) */
  canDelete: boolean;
}

/** 리뷰에 좋아요를 누른 회원 */
export interface ReviewLikers {
  /** 가나다순, 최대 100명 */
  nicknames: string[];
  /** 100명이 넘어도 전체 수 */
  total: number;
}

/** 관리자가 만드는 퀴즈 문제: 정답 하나와 오답 셋 */
export interface QuizDraftQuestion {
  prompt: string;
  answer: string;
  wrong: string[];
}

export interface QuizDraft {
  slug: string;
  title: string;
  /** 아직 퀴즈가 없으면 빈 배열 */
  questions: QuizDraftQuestion[];
  /** 미리 준비된 문제를 보여주는 것이고 아직 저장하지 않았으면 true */
  prepared: boolean;
  /** 처음부터 있던 작품의 퀴즈는 고칠 수만 있고 없앨 수 없다. */
  canDelete: boolean;
}

/** 회원이 작품을 추가할 때의 검색 결과 */
export interface AnimeSearch {
  items: AnilistCandidate[];
  /** 오늘 더 추가할 수 있는 작품 수 */
  remaining: number;
}

/** 로그인한 회원 본인에게만 보내는 정보 */
export interface Viewer extends Account {
  /** 아직 보지 않은 새 소식 수 */
  unread: number;
  /** 관리자면 처리할 신고 수, 아니면 null */
  openReports: number | null;
}

/** 내 글이나 내 댓글에 다른 사람이 남긴 댓글 */
export interface Notification {
  id: string;
  /** reply는 내 댓글의 답글, comment는 내 글·리뷰·월드컵의 댓글 */
  type: 'reply' | 'comment';
  nickname: string;
  /** hidden이면 빈 문자열 */
  body: string;
  /** 남의 스포일러 리뷰나 월드컵에 달린 답글이라 내용을 보내지 않았으면 true */
  hidden: boolean;
  createdAt: string;
  unread: boolean;
  target: { kind: CommentKind; id: string; title: string };
}

export interface RankingEntry {
  rank: number;
  nickname: string;
  score: number;
  golds: number;
  quizzes: number;
  mine: boolean;
}

export interface Ranking {
  entries: RankingEntry[];
  /** 순위표에 없더라도 내 순위. 로그인하지 않았거나 퀴즈를 푼 적이 없으면 null */
  me: RankingEntry | null;
}

export type ReportReason = '욕설·비방' | '스포일러' | '광고·도배' | '음란·불쾌한 내용' | '기타';

export type ReportKind = BoardKind | 'comments' | 'worldcups' | 'tiers';

/** 같은 대상에 들어온 신고를 묶은 것 (관리자용) */
export interface Report {
  kind: ReportKind;
  id: string;
  count: number;
  reasons: string[];
  latest: string;
  nickname: string;
  excerpt: string;
  /** 신고된 내용이 있는 게시판 글, 월드컵, 티어표. 덕점판이 만든 월드컵의 id는 strongest */
  link: { kind: CommentKind | 'tiers'; id: string };
  /** 관리자가 가렸으면 true. 월드컵과 티어표만 가릴 수 있다 */
  hidden: boolean;
}

export type WatchStatus = 'want' | 'watching' | 'done';

/** 내 애니 목록의 작품 하나 */
export interface WatchEntry {
  slug: string;
  title: string;
  cover: string;
  status: WatchStatus;
}

/** 누구나 볼 수 있는 회원 프로필 */
export interface Profile {
  nickname: string;
  ranking: { rank: number; score: number } | null;
  badges: EarnedBadge[];
  board: BoardPage;
}

/** 몇 강인지 */
export type WorldcupSize = 4 | 8 | 16 | 32 | 64 | 128;

export interface WorldcupCandidate {
  id: string;
  name: string;
  /** 없으면 이름 첫 글자를 보여준다. 덕점판이 만든 것은 번호 대신 그림의 전체 주소다 */
  photoId: string | null;
  /** 덕점판이 만든 월드컵에서 이름 아래에 보여줄 작품 이름 */
  work?: string;
}

export interface WorldcupSummary {
  id: string;
  title: string;
  nickname: string;
  /** 후보가 모두 들어가는 가장 작은 강. 후보가 13개면 16 */
  size: WorldcupSize;
  /** 3~128개. size보다 적으면 짝이 안 맞는 판에 부전승이 하나 생긴다 */
  candidateCount: number;
  spoiler: boolean;
  createdAt: string;
  /** 관리자가 가림. 만든 사람과 관리자에게만 true로 보인다 */
  hidden: boolean;
  /** 앞 후보 두 명. 스포일러면 빈 배열 */
  preview: WorldcupCandidate[];
}

export interface WorldcupPage {
  items: WorldcupSummary[];
  total: number;
  page: number;
  pageCount: number;
}

export interface WorldcupDetail extends WorldcupSummary {
  candidates: WorldcupCandidate[];
  canEdit: boolean;
  canDelete: boolean;
  canReport: boolean;
}

/** 만들기와 고치기에 보내는 값 */
export interface WorldcupDraft {
  title: string;
  spoiler: boolean;
  /** 3~128개. 고칠 때 원래 있던 후보는 id를 함께 보낸다 */
  candidates: { id?: string; name: string; photoId: string | null; /** 화면에서 본 칸 번호. 안내에만 쓴다 */ number?: number }[];
  /** 고치기 화면을 열 때 있던 후보의 id. 그 사이 다른 탭에서 넣은 후보를 모르고 지우지 않게 견준다 */
  seen?: string[];
}

/** 모두의 1등. 누가 뽑았는지는 아무에게도 보내지 않는다 */
export interface WorldcupPicks {
  total: number;
  /** 한 명이라도 뽑은 후보만, 많은 순서 */
  ranks: { candidateId: string; rank: number; count: number }[];
  /** 내가 마지막으로 뽑은 후보 */
  myPick: string | null;
  /** 삭제된 댓글은 빼고 센 수 */
  commentCount: number;
}

export interface WorldcupResults extends WorldcupPicks {
  comments: BoardComment[];
  canComment: boolean;
}

export interface WorldcupPhotoUsage { usedBytes: number; maxBytes: number }

/** 티어표에 넣을 것 하나 */
export interface TierItem {
  id: string;
  /** 사진만 올렸으면 빈 문자열 */
  name: string;
  photoId: string | null;
}

export interface TierSummary {
  id: string;
  title: string;
  nickname: string;
  /** 3~128개 */
  itemCount: number;
  spoiler: boolean;
  createdAt: string;
  /** 관리자가 가림. 만든 사람과 관리자에게만 true로 보인다 */
  hidden: boolean;
  /** 앞의 두 개. 스포일러면 빈 배열 */
  preview: TierItem[];
}

export interface TierPage {
  items: TierSummary[];
  total: number;
  page: number;
  pageCount: number;
}

/** 회원이 만든 티어표. 줄에 넣은 결과는 서버에 저장하지 않는다 */
export interface TierDetail extends TierSummary {
  items: TierItem[];
  canEdit: boolean;
  canDelete: boolean;
  canReport: boolean;
}

/** 만들기와 고치기에 보내는 값 */
export interface TierDraft {
  title: string;
  spoiler: boolean;
  /** 3~128개. 이름과 사진 중 하나는 있어야 한다. 고칠 때 원래 있던 것은 id를 함께 보낸다 */
  items: { id?: string; name: string; photoId: string | null; /** 화면에서 본 칸 번호. 안내에만 쓴다 */ number?: number }[];
  /** 고치기 화면을 열 때 있던 id. 그 사이 다른 탭에서 넣은 것을 모르고 지우지 않게 견준다 */
  seen?: string[];
}
