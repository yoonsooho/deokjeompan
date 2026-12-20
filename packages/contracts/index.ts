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

export interface CatalogRefreshResult {
  updated: number;
}
