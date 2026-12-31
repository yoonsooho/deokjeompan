import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, NotFoundException, Param, Put } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import type { WatchEntry, WatchStatus } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { CatalogService } from './catalog.service';
import { CutlogDatabase } from '../common/database';
import { watchlist } from '../common/schema';

const statuses: readonly WatchStatus[] = ['want', 'watching', 'done'];

/** 내 애니 목록: 보고 싶어요, 보는 중, 다 봤어요 */
@Controller('watchlist')
export class WatchlistController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly catalog: CatalogService,
    private readonly storage: CutlogDatabase,
  ) {}

  /** 최근에 바꾼 순서 */
  @Get()
  list(@Headers('authorization') authorization?: string): WatchEntry[] {
    const { id } = this.accounts.requireAccount(authorization);
    const rows = this.storage.db.select().from(watchlist).where(eq(watchlist.accountId, id))
      .orderBy(desc(watchlist.updatedAt), sql`rowid DESC`).all();
    return rows.flatMap(({ animeSlug: slug, status }) => {
      const anime = this.catalog.find(slug);
      return anime ? [{ slug, title: anime.title, cover: anime.cover, status }] : [];
    });
  }

  @Put(':slug')
  @HttpCode(204)
  set(@Param('slug') slug: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const { id } = this.accounts.requireAccount(authorization);
    if (!this.catalog.find(slug)) throw new NotFoundException('작품을 찾을 수 없어요.');
    const value = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).status : undefined;
    const status = statuses.find((item) => item === value);
    if (!status) throw new BadRequestException('목록을 다시 골라 주세요.');
    const change = { status, updatedAt: new Date().toISOString() };
    this.storage.db.insert(watchlist).values({ accountId: id, animeSlug: slug, ...change })
      .onConflictDoUpdate({ target: [watchlist.accountId, watchlist.animeSlug], set: change }).run();
  }

  @Delete(':slug')
  @HttpCode(204)
  remove(@Param('slug') slug: string, @Headers('authorization') authorization?: string) {
    const { id } = this.accounts.requireAccount(authorization);
    this.storage.db.delete(watchlist).where(and(eq(watchlist.accountId, id), eq(watchlist.animeSlug, slug))).run();
  }
}
