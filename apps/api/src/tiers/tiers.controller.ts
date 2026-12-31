import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import type { TierDetail, TierPage, TierSummary, WorldcupDraft, WorldcupPage, WorldcupSummary } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { fieldsOf, line, parsePage, slotNumber } from '../worldcups/draft-fields';
import { findOfficial, officialTiers } from '../worldcups/official';
import { hiddenTierMessage, TiersService } from './tiers.service';

/** 이름과 사진 중 하나만 있어도 된다. 둘 다 없는 칸은 뺀다. */
function parseDraft(body: unknown): WorldcupDraft {
  const { title: rawTitle, spoiler, items, seen } = fieldsOf(body);
  const title = line(rawTitle, 2, 40);
  if (!title) throw new BadRequestException('주제를 2~40자로 적어 주세요.');
  if (typeof spoiler !== 'boolean') throw new BadRequestException('스포일러가 있는지 확인해 주세요.');
  if (!Array.isArray(items) || items.length > 128) throw new BadRequestException('3개부터 128개까지 넣을 수 있어요.');
  const names = new Set<string>();
  const candidates = items.map((value: unknown, index) => {
    const { id, name: rawName, photoId, number } = fieldsOf(value);
    if (photoId !== null && typeof photoId !== 'string') throw new BadRequestException(`${index + 1}번 사진을 확인해 주세요.`);
    const name = typeof rawName === 'string' && !rawName.trim() ? '' : line(rawName, 1, 20);
    if (name === null) throw new BadRequestException(`${index + 1}번 이름을 20자까지 적어 주세요.`);
    if (name && names.has(name)) throw new BadRequestException(`이름이 같은 것이 있어요: ${name}`);
    names.add(name);
    if (id !== undefined && typeof id !== 'string') throw new BadRequestException(`${index + 1}번을 확인해 주세요.`);
    return { id, name, photoId, number: slotNumber(number, index) };
  }).filter(({ name, photoId }) => name || photoId);
  if (candidates.length < 3) throw new BadRequestException('3개 이상 넣어 주세요.');
  if (seen !== undefined && !Array.isArray(seen)) throw new BadRequestException('넣을 것을 확인해 주세요.');
  return { title, spoiler, candidates, seen };
}

const summaryOf = ({ id, title, nickname, candidateCount, spoiler, createdAt, hidden, preview }: WorldcupSummary): TierSummary =>
  ({ id, title, nickname, itemCount: candidateCount, spoiler, createdAt, hidden, preview });

const pageOf = ({ items, ...page }: WorldcupPage): TierPage => ({ ...page, items: items.map(summaryOf) });

@Controller()
export class TiersController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly tiers: TiersService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('tiers')
  list(@Query('page') page?: string): TierPage {
    return pageOf(this.tiers.list(parsePage(page)));
  }

  @Get('tiers/mine')
  mine(@Headers('authorization') authorization: string | undefined, @Query('page') page?: string): TierPage {
    return pageOf(this.tiers.listBy(this.accounts.requireAccount(authorization).id, parsePage(page)));
  }

  /** 덕점판이 만든 티어표. 웹이 목록 맨 위에 놓는다. */
  @Get('tiers/official')
  official(): TierSummary[] {
    return officialTiers.map(summaryOf);
  }

  @Get('tiers/:id')
  detail(@Param('id') id: string, @Headers('authorization') authorization?: string): TierDetail {
    const official = findOfficial(officialTiers, id);
    if (official) return { ...summaryOf(official), items: official.candidates, canEdit: false, canDelete: false, canReport: false };
    const tier = this.require(id);
    const viewer = this.accounts.findAccount(authorization);
    const mine = viewer?.id === tier.accountId;
    const canDelete = mine || (viewer !== null && this.accounts.isAdmin(viewer));
    if (tier.hidden && !canDelete) throw new ForbiddenException(hiddenTierMessage);
    return { ...summaryOf(tier), items: tier.candidates, canEdit: mine && !tier.hidden, canDelete, canReport: viewer !== null && !mine && !tier.hidden };
  }

  @Post('tiers')
  create(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const { id } = this.accounts.requireAccount(authorization);
    const draft = parseDraft(body);
    this.tiers.requireRoom(id);
    this.limiter.check('tier', id);
    const created = this.tiers.create(id, draft);
    this.limiter.record('tier', id);
    return { id: created };
  }

  @Put('tiers/:id')
  @HttpCode(204)
  update(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const account = this.accounts.requireAccount(authorization);
    const tier = this.require(id);
    if (tier.accountId !== account.id) throw new ForbiddenException('내가 만든 티어표만 고칠 수 있어요.');
    if (tier.hidden) throw new ConflictException('관리자가 가린 티어표는 고칠 수 없어요.');
    this.tiers.update(id, account.id, parseDraft(body));
  }

  @Delete('tiers/:id')
  @HttpCode(204)
  remove(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    const account = this.accounts.requireAccount(authorization);
    if (this.require(id).accountId !== account.id && !this.accounts.isAdmin(account)) throw new ForbiddenException('내가 만든 티어표만 지울 수 있어요.');
    this.tiers.remove(id);
  }

  @Put('admin/tiers/:id/hidden')
  @HttpCode(204)
  setHidden(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    if (!this.accounts.isAdmin(this.accounts.requireAccount(authorization))) throw new ForbiddenException('관리자만 사용할 수 있어요.');
    const { hidden } = fieldsOf(body);
    if (typeof hidden !== 'boolean') throw new BadRequestException('가릴지 다시 보일지 골라 주세요.');
    this.require(id);
    this.tiers.setHidden(id, hidden);
  }

  private require(id: string) {
    const tier = this.tiers.find(id);
    if (!tier) throw new NotFoundException('지워졌거나 없는 티어표예요.');
    return tier;
  }
}
