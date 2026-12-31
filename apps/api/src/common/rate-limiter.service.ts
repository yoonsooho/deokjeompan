import { HttpException, HttpStatus, Injectable } from '@nestjs/common';

const minute = 60_000;

/** 정해진 시간 안에 몇 번까지 되는지 */
export const limits = {
  /** 같은 곳에서 같은 아이디로 로그인 실패 */
  loginFailure: { max: 10, window: 15 * minute },
  /** 같은 곳에서 여러 아이디로 로그인 실패 */
  loginFailureByClient: { max: 50, window: 15 * minute },
  /** 같은 곳에서 인증번호 받기 */
  emailCode: { max: 10, window: 60 * minute },
  /** 같은 이메일 주소로 인증번호 보내기. 남의 메일함을 채우지 못하게 한다. */
  emailCodeByAddress: { max: 3, window: 10 * minute },
  /** 하루에 보내는 메일 전체. Gmail은 하루 500통쯤에서 막히므로 여유를 둔다. */
  emailCodeShared: { max: 400, window: 24 * 60 * minute },
  register: { max: 10, window: 60 * minute },
  rename: { max: 3, window: 24 * 60 * minute },
  review: { max: 30, window: 5 * minute },
  post: { max: 5, window: 5 * minute },
  /** 회원 한 명의 AniList 검색 */
  anilistSearch: { max: 15, window: minute },
  /** 모든 회원의 AniList 요청을 합쳐서. AniList가 1분에 30번까지만 받아 주므로 관리자와 자동 갱신 몫을 남긴다. */
  anilistShared: { max: 20, window: minute },
  report: { max: 10, window: 10 * minute },
  comment: { max: 20, window: 5 * minute },
  /** 지우고 다시 만드는 것도 센다. */
  worldcup: { max: 5, window: 24 * 60 * minute },
  tier: { max: 5, window: 24 * 60 * minute },
  /** 같은 곳에서 월드컵 1등 저장. 학교처럼 여럿이 한 주소를 쓰기도 해서 넉넉히 둔다. */
  worldcupPick: { max: 60, window: 10 * minute },
  worldcupPhoto: { max: 100, window: 24 * 60 * minute },
} as const;

type Limit = keyof typeof limits;

/**
 * 짧은 시간에 너무 많이 하는 요청을 막는다. (비밀번호 무차별 대입, 도배)
 * 서버가 한 대라 메모리에만 기억한다. 서버를 여러 대로 늘리면 Redis 같은 공용 저장소로 옮겨야 한다.
 */
@Injectable()
export class RateLimiter {
  private readonly hits = new Map<string, { times: number[]; window: number }>();

  /** 한도를 넘었으면 429로 거절한다. 세지는 않는다. */
  check(limit: Limit, who: string) {
    if (this.recent(limit, who).length >= limits[limit].max) {
      const daily = limits[limit].window >= 24 * 60 * minute;
      throw new HttpException(daily ? '오늘 할 수 있는 횟수를 다 썼어요. 내일 다시 해 주세요.' : '너무 자주 시도했어요. 잠시 후 다시 해 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    }
  }

  record(limit: Limit, who: string) {
    if (this.hits.size > 10_000) this.prune();
    this.hits.set(`${limit}:${who}`, { times: [...this.recent(limit, who), Date.now()], window: limits[limit].window });
  }

  /** 확인하고 바로 한 번 센다. */
  use(limit: Limit, who: string) {
    this.check(limit, who);
    this.record(limit, who);
  }

  /** 마지막에 센 한 번을 되돌린다. */
  undo(limit: Limit, who: string) {
    this.hits.get(`${limit}:${who}`)?.times.pop();
  }

  clear(limit: Limit, who: string) {
    this.hits.delete(`${limit}:${who}`);
  }

  private recent(limit: Limit, who: string) {
    const since = Date.now() - limits[limit].window;
    return (this.hits.get(`${limit}:${who}`)?.times ?? []).filter((time) => time > since);
  }

  private prune() {
    const now = Date.now();
    for (const [key, { times, window }] of this.hits) {
      if (!times.length || times[times.length - 1] <= now - window) this.hits.delete(key);
    }
  }
}
