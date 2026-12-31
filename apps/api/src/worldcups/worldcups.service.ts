import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, notInArray, type SQL } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import type { WorldcupCandidate, WorldcupDraft, WorldcupPage, WorldcupSize, WorldcupSummary } from '@cutlog/contracts';
import { CutlogDatabase } from '../common/database';
import { accounts, reports, worldcupCandidates, worldcupPhotos, worldcupPicks, worldcups } from '../common/schema';

const pageSize = 12;
const maxPerAccount = 10;
const sizes: WorldcupSize[] = [4, 8, 16, 32, 64, 128];

export const hiddenMessage = '관리자가 확인하고 가린 월드컵이에요.';

/** 티어표도 같은 테이블을 써서, 다른 것과 안내 문구만 여기 모은다. */
export interface CupVariant {
  kind: 'worldcup' | 'tier';
  reportKind: 'worldcups' | 'tiers';
  full: string;
  changed: string;
  photo: (number: number) => string;
}

/** 화면에 보내는 값에, 권한을 정할 때 쓰는 만든 사람의 계정 id를 더한 것 */
export type WorldcupRecord = WorldcupSummary & { candidates: WorldcupCandidate[]; accountId: string };

type Transaction = Parameters<Parameters<CutlogDatabase['db']['transaction']>[0]>[0];

/** 회원이 만든 이상형 월드컵. 티어표(tiers/tiers.service.ts)가 이어받아 쓴다. */
@Injectable()
export class WorldcupsService {
  protected readonly variant: CupVariant = {
    kind: 'worldcup', reportKind: 'worldcups',
    full: `월드컵은 ${maxPerAccount}개까지 만들 수 있어요. 안 쓰는 것을 지우고 다시 만들어 주세요.`,
    changed: '후보가 바뀌었어요. 화면을 새로 열고 다시 고쳐 주세요.',
    photo: (number) => `${number}번째 후보의 사진을 쓸 수 없어요. 사진을 다시 올려 주세요.`,
  };
  private readonly db: CutlogDatabase['db'];

  constructor(storage: CutlogDatabase) {
    this.db = storage.db;
  }

  /** 누구나 보는 목록. 가려진 것은 만든 사람과 관리자에게도 나오지 않는다. */
  list(page: number): WorldcupPage {
    return this.page(isNull(worldcups.hiddenAt), page);
  }

  /** 내가 만든 것. 가려진 것도 나온다. */
  listBy(accountId: string, page: number): WorldcupPage {
    return this.page(eq(worldcups.accountId, accountId), page);
  }

  find(id: string): WorldcupRecord | null {
    return this.records(eq(worldcups.id, id), 1, 0)[0] ?? null;
  }

  requireRoom(accountId: string) {
    const { total } = this.db.select({ total: count() }).from(worldcups).where(this.only(eq(worldcups.accountId, accountId))).get()!;
    if (total >= maxPerAccount) {
      throw new ConflictException(this.variant.full);
    }
  }

  create(accountId: string, draft: WorldcupDraft): string {
    const id = randomUUID();
    this.db.transaction((tx) => {
      this.requireRoom(accountId);
      tx.insert(worldcups).values({ id, kind: this.variant.kind, accountId, title: draft.title, spoiler: draft.spoiler, createdAt: new Date().toISOString() }).run();
      this.saveCandidates(tx, id, accountId, draft.candidates);
    }, { behavior: 'immediate' });
    return id;
  }

  /** 원래 있던 후보는 id를 그대로 둔다. 전에 보낸 결과 링크가 후보 id를 가리킨다. */
  update(id: string, accountId: string, draft: WorldcupDraft) {
    this.db.transaction((tx) => {
      const known = tx.select({ id: worldcupCandidates.id }).from(worldcupCandidates).where(eq(worldcupCandidates.worldcupId, id)).all().map((row) => row.id);
      if (draft.seen && known.some((candidate) => !draft.seen!.includes(candidate))) throw new BadRequestException(this.variant.changed);
      // 후보를 지우면 붙은 사진도 지워지므로 먼저 떼어 두고, 다시 붙지 않은 것만 마지막에 지운다.
      const attached = tx.select({ id: worldcupPhotos.id }).from(worldcupPhotos).where(inArray(worldcupPhotos.candidateId, known)).all().map((row) => row.id);
      tx.update(worldcupPhotos).set({ candidateId: null }).where(inArray(worldcupPhotos.id, attached)).run();
      tx.delete(worldcupCandidates).where(eq(worldcupCandidates.worldcupId, id)).run();
      tx.update(worldcups).set({ title: draft.title, spoiler: draft.spoiler }).where(eq(worldcups.id, id)).run();
      this.saveCandidates(tx, id, accountId, draft.candidates, new Set(known));
      tx.delete(worldcupPhotos).where(and(inArray(worldcupPhotos.id, attached), isNull(worldcupPhotos.candidateId))).run();
      // 이번에 빠진 후보를 뽑은 것만 지운다. 이름이나 사진만 고친 후보의 것은 남는다.
      tx.delete(worldcupPicks).where(and(eq(worldcupPicks.worldcupId, id), notInArray(worldcupPicks.candidateId,
        tx.select({ id: worldcupCandidates.id }).from(worldcupCandidates).where(eq(worldcupCandidates.worldcupId, id))))).run();
    }, { behavior: 'immediate' });
  }

  /** 후보, 사진, 신고, 댓글, 1등 선택도 함께 지워진다. (외래 키와 트리거) */
  remove(id: string) {
    this.db.delete(worldcups).where(this.only(eq(worldcups.id, id))).run();
  }

  /** 관리자가 가리거나 다시 보이게 한다. 다시 보이게 하면 신고도 닫는다. */
  setHidden(id: string, hidden: boolean) {
    this.db.transaction((tx) => {
      if (hidden) {
        tx.update(worldcups).set({ hiddenAt: new Date().toISOString() }).where(and(eq(worldcups.id, id), isNull(worldcups.hiddenAt))).run();
      } else {
        tx.update(worldcups).set({ hiddenAt: null }).where(eq(worldcups.id, id)).run();
        tx.delete(reports).where(and(eq(reports.kind, this.variant.reportKind), eq(reports.targetId, id))).run();
      }
    }, { behavior: 'immediate' });
  }

  /** 가린 월드컵. 최근에 가린 것부터 */
  hiddenOnes(): { id: string; hiddenAt: string }[] {
    return this.db.select({ id: worldcups.id, hiddenAt: worldcups.hiddenAt }).from(worldcups)
      .where(this.only(isNotNull(worldcups.hiddenAt))).orderBy(desc(worldcups.hiddenAt)).all() as { id: string; hiddenAt: string }[];
  }

  /** 월드컵과 티어표가 서로의 목록과 주소에 나오지 않게, 찾을 때는 늘 이것을 거친다. */
  private only(where: SQL): SQL {
    return and(eq(worldcups.kind, this.variant.kind), where)!;
  }

  private page(where: SQL, page: number): WorldcupPage {
    const { total } = this.db.select({ total: count() }).from(worldcups).where(this.only(where)).get()!;
    const pageCount = Math.max(1, Math.ceil(total / pageSize));
    const current = Math.min(page, pageCount);
    const items = this.records(where, pageSize, (current - 1) * pageSize)
      .map(({ accountId, candidates, ...summary }): WorldcupSummary => summary);
    return { items, total, page: current, pageCount };
  }

  private records(where: SQL, limit: number, offset: number): WorldcupRecord[] {
    const rows = this.db.select({
      id: worldcups.id, accountId: worldcups.accountId, title: worldcups.title, nickname: accounts.nickname,
      spoiler: worldcups.spoiler, createdAt: worldcups.createdAt, hiddenAt: worldcups.hiddenAt,
    }).from(worldcups).innerJoin(accounts, eq(accounts.id, worldcups.accountId))
      .where(this.only(where)).orderBy(desc(worldcups.createdAt), desc(worldcups.id)).limit(limit).offset(offset).all();
    const all = this.db.select({
      worldcupId: worldcupCandidates.worldcupId, id: worldcupCandidates.id, name: worldcupCandidates.name, photoId: worldcupPhotos.id,
    }).from(worldcupCandidates).leftJoin(worldcupPhotos, eq(worldcupPhotos.candidateId, worldcupCandidates.id))
      .where(inArray(worldcupCandidates.worldcupId, rows.map((row) => row.id))).orderBy(asc(worldcupCandidates.position)).all();
    return rows.map(({ hiddenAt, ...row }) => {
      const candidates = all.filter((candidate) => candidate.worldcupId === row.id).map(({ id, name, photoId }) => ({ id, name, photoId }));
      return {
        ...row, candidates, size: sizes.find((size) => size >= candidates.length) ?? 128, candidateCount: candidates.length, hidden: hiddenAt !== null,
        preview: row.spoiler ? [] : candidates.slice(0, 2),
      };
    });
  }

  /** 후보를 순서대로 넣고 사진을 붙인다. known은 이 월드컵에 원래 있던 후보 id */
  private saveCandidates(tx: Transaction, worldcupId: string, accountId: string, candidates: WorldcupDraft['candidates'], known = new Set<string>()) {
    candidates.forEach(({ id: oldId, name, photoId, number }, position) => {
      // 한 번 쓴 id는 빼서, 같은 후보를 두 번 보낸 것도 거절한다.
      if (oldId !== undefined && !known.delete(oldId)) throw new BadRequestException(this.variant.changed);
      const id = oldId ?? randomUUID();
      tx.insert(worldcupCandidates).values({ id, worldcupId, position, name }).run();
      if (photoId === null) return;
      // 내가 올렸고 아무 데도 붙지 않은 사진만 붙는다. 두 번 쓰면 두 번째는 여기서 걸린다.
      const attached = tx.update(worldcupPhotos).set({ candidateId: id })
        .where(and(eq(worldcupPhotos.id, photoId), eq(worldcupPhotos.accountId, accountId), isNull(worldcupPhotos.candidateId))).run().changes;
      if (!attached) throw new BadRequestException(this.variant.photo(number ?? position + 1));
    });
  }
}
