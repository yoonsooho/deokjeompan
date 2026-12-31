import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, inArray } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import type { Account, WorldcupPicks } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { CutlogDatabase } from '../common/database';
import { worldcupPicks } from '../common/schema';
import { findOfficial, officialCups } from './official';
import { strongestCandidates, strongestId } from './strongest';
import { WorldcupsService } from './worldcups.service';

/** 1등을 뽑은 사람. 로그인했으면 account가 있고, guestId는 브라우저마다 다른 번호다. */
export interface Voter {
  account: Account | null;
  guestId: string | null;
}

const accountVoter = (account: Account) => `account:${account.id}`;
/** 쿠키의 번호를 그대로 두지 않아, DB가 새어 나가도 남의 선택을 바꿀 수 없다. */
const guestVoter = (guestId: string) => `guest:${createHash('sha256').update(guestId).digest('hex')}`;

/** 월드컵이 끝난 뒤 저장하는 1등과 모두의 순위. 회원이 만든 것과 최강자 월드컵이 함께 쓴다. */
@Injectable()
export class WorldcupPicksService {
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase, private readonly worldcups: WorldcupsService, private readonly accounts: AccountsService) {
    this.db = storage.db;
  }

  /** 볼 수 있는 월드컵의 후보 id와 가려졌는지. 가려진 것은 만든 사람과 관리자만 볼 수 있다. */
  require(id: string, viewer: Account | null, hiddenMessage: string): { candidateIds: string[]; hidden: boolean } {
    if (id === strongestId) return { candidateIds: strongestCandidates, hidden: false };
    const official = findOfficial(officialCups, id);
    if (official) return { candidateIds: official.candidates.map((candidate) => candidate.id), hidden: false };
    const worldcup = this.worldcups.find(id);
    if (!worldcup) throw new NotFoundException('지워졌거나 없는 월드컵이에요.');
    if (worldcup.hidden && !(viewer && (viewer.id === worldcup.accountId || this.accounts.isAdmin(viewer)))) throw new ForbiddenException(hiddenMessage);
    return { candidateIds: worldcup.candidates.map((candidate) => candidate.id), hidden: worldcup.hidden };
  }

  /** 새로 저장할 때. 가려진 동안에는 볼 수 있는 사람도 남길 수 없다. */
  requireOpen(id: string, viewer: Account | null, hiddenMessage: string): string[] {
    const { candidateIds, hidden } = this.require(id, viewer, hiddenMessage);
    if (hidden) throw new ConflictException(hiddenMessage);
    return candidateIds;
  }

  /** 다시 하면 마지막 선택으로 바뀐다. 가입 전에 뽑은 것이 있으면 회원의 것 하나로 합친다. */
  save(worldcupId: string, { account, guestId }: Voter, candidateId: string) {
    this.db.transaction((tx) => {
      if (!this.requireOpen(worldcupId, account, '가려진 월드컵이라 선택을 저장하지 않았어요.').includes(candidateId)) {
        throw new ConflictException('그 사이 후보가 바뀌어서 내 선택은 세지 못했어요.');
      }
      if (account && guestId) tx.delete(worldcupPicks).where(and(eq(worldcupPicks.worldcupId, worldcupId), eq(worldcupPicks.voter, guestVoter(guestId)))).run();
      tx.insert(worldcupPicks).values({ worldcupId, voter: account ? accountVoter(account) : guestVoter(guestId!), accountId: account?.id ?? null, candidateId })
        .onConflictDoUpdate({ target: [worldcupPicks.worldcupId, worldcupPicks.voter], set: { candidateId } }).run();
    }, { behavior: 'immediate' });
  }

  /** 많이 뽑힌 순서. 수가 같으면 순위도 같고 후보 순서대로 놓는다. */
  summary(worldcupId: string, candidateIds: string[], { account, guestId }: Voter): Omit<WorldcupPicks, 'commentCount'> {
    const rows = this.db.select({ candidateId: worldcupPicks.candidateId, count: count() }).from(worldcupPicks)
      .where(and(eq(worldcupPicks.worldcupId, worldcupId), inArray(worldcupPicks.candidateId, candidateIds))).groupBy(worldcupPicks.candidateId).all()
      .sort((a, b) => b.count - a.count || candidateIds.indexOf(a.candidateId) - candidateIds.indexOf(b.candidateId));
    const pickOf = (voter: string | null) => voter && this.db.select().from(worldcupPicks)
      .where(and(eq(worldcupPicks.worldcupId, worldcupId), eq(worldcupPicks.voter, voter))).get()?.candidateId;
    const mine = pickOf(account && accountVoter(account)) || pickOf(guestId && guestVoter(guestId)) || null;
    return {
      total: rows.reduce((sum, row) => sum + row.count, 0),
      ranks: rows.map((row) => ({ ...row, rank: rows.filter((other) => other.count > row.count).length + 1 })),
      myPick: mine && candidateIds.includes(mine) ? mine : null,
    };
  }
}
