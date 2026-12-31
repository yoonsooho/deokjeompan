import { BadRequestException, Body, Controller, Delete, Get, Headers, HttpCode, NotFoundException, Param, Put } from '@nestjs/common';
import type { WatchEntry, WatchStatus } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { CatalogService } from './catalog.service';
import { CutlogDatabase } from '../common/database';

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
    const rows = this.storage.connection.prepare('SELECT anime_slug, status FROM watchlist WHERE account_id = ? ORDER BY updated_at DESC, rowid DESC')
      .all(id) as unknown as { anime_slug: string; status: WatchStatus }[];
    return rows.flatMap(({ anime_slug: slug, status }) => {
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
    this.storage.connection.prepare(`
      INSERT INTO watchlist (account_id, anime_slug, status, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (account_id, anime_slug) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at
    `).run(id, slug, status, new Date().toISOString());
  }

  @Delete(':slug')
  @HttpCode(204)
  remove(@Param('slug') slug: string, @Headers('authorization') authorization?: string) {
    const { id } = this.accounts.requireAccount(authorization);
    this.storage.connection.prepare('DELETE FROM watchlist WHERE account_id = ? AND anime_slug = ?').run(id, slug);
  }
}
