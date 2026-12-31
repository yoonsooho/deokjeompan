import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import type { WorldcupDetail, WorldcupDraft, WorldcupPage } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { hiddenMessage, WorldcupsService } from './worldcups.service';

const parsePage = (value: unknown) => typeof value === 'string' && /^\d{1,6}$/.test(value) ? Math.max(1, Number(value)) : 1;

const fieldsOf = (value: unknown) => (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;

/** 앞뒤 빈칸을 뺀 한 줄 글. 길이가 맞지 않거나 보이는 글자가 없으면 null */
function line(value: unknown, min: number, max: number): string | null {
  const result = typeof value === 'string' ? value.normalize('NFC').trim() : '';
  const visible = /[^\p{Cc}\p{Cf}\p{Z}\u115f\u1160\u2800\u3164\uffa0]/u.test(result);
  return visible && !/\p{Cc}/u.test(result) && result.length >= min && result.length <= max ? result : null;
}

function parseDraft(body: unknown): WorldcupDraft {
  const { title: rawTitle, spoiler, candidates: rawCandidates, seen } = fieldsOf(body);
  const title = line(rawTitle, 2, 40);
  if (!title) throw new BadRequestException('주제를 2~40자로 적어 주세요.');
  if (typeof spoiler !== 'boolean') throw new BadRequestException('스포일러가 있는지 확인해 주세요.');
  if (!Array.isArray(rawCandidates) || rawCandidates.length < 3 || rawCandidates.length > 128) {
    throw new BadRequestException('후보는 3개부터 128개까지 넣을 수 있어요.');
  }
  const names = new Set<string>();
  const candidates = rawCandidates.map((value: unknown, index) => {
    const { id, name: rawName, photoId } = fieldsOf(value);
    const name = line(rawName, 1, 20);
    if (!name) throw new BadRequestException(`${index + 1}번째 후보의 이름을 1~20자로 적어 주세요.`);
    if (names.has(name)) throw new BadRequestException(`이름이 같은 후보가 있어요: ${name}`);
    names.add(name);
    if (id !== undefined && typeof id !== 'string') throw new BadRequestException(`${index + 1}번째 후보를 확인해 주세요.`);
    if (photoId !== null && typeof photoId !== 'string') throw new BadRequestException(`${index + 1}번째 후보의 사진을 확인해 주세요.`);
    return { id, name, photoId };
  });
  if (seen !== undefined && !Array.isArray(seen)) throw new BadRequestException('후보를 확인해 주세요.');
  return { title, spoiler, candidates, seen };
}

@Controller()
export class WorldcupsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly worldcups: WorldcupsService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('worldcups')
  list(@Query('page') page?: string): WorldcupPage {
    return this.worldcups.list(parsePage(page));
  }

  @Get('worldcups/mine')
  mine(@Headers('authorization') authorization: string | undefined, @Query('page') page?: string): WorldcupPage {
    return this.worldcups.listBy(this.accounts.requireAccount(authorization).id, parsePage(page));
  }

  @Get('worldcups/:id')
  detail(@Param('id') id: string, @Headers('authorization') authorization?: string): WorldcupDetail {
    const { accountId, ...worldcup } = this.require(id);
    const viewer = this.accounts.findAccount(authorization);
    const mine = viewer?.id === accountId;
    const canDelete = mine || (viewer !== null && this.accounts.isAdmin(viewer));
    if (worldcup.hidden && !canDelete) throw new ForbiddenException(hiddenMessage);
    return { ...worldcup, canEdit: mine && !worldcup.hidden, canDelete, canReport: viewer !== null && !mine && !worldcup.hidden };
  }

  @Post('worldcups')
  create(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const { id } = this.accounts.requireAccount(authorization);
    const draft = parseDraft(body);
    this.worldcups.requireRoom(id);
    this.limiter.check('worldcup', id);
    const created = this.worldcups.create(id, draft);
    this.limiter.record('worldcup', id);
    return { id: created };
  }

  @Put('worldcups/:id')
  @HttpCode(204)
  update(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const account = this.accounts.requireAccount(authorization);
    const worldcup = this.require(id);
    if (worldcup.accountId !== account.id) throw new ForbiddenException('내가 만든 월드컵만 고칠 수 있어요.');
    if (worldcup.hidden) throw new ConflictException('관리자가 가린 월드컵은 고칠 수 없어요.');
    this.worldcups.update(id, account.id, parseDraft(body));
  }

  @Delete('worldcups/:id')
  @HttpCode(204)
  remove(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    const account = this.accounts.requireAccount(authorization);
    if (this.require(id).accountId !== account.id && !this.accounts.isAdmin(account)) {
      throw new ForbiddenException('내가 만든 월드컵만 지울 수 있어요.');
    }
    this.worldcups.remove(id);
  }

  @Put('admin/worldcups/:id/hidden')
  @HttpCode(204)
  setHidden(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    if (!this.accounts.isAdmin(this.accounts.requireAccount(authorization))) throw new ForbiddenException('관리자만 사용할 수 있어요.');
    const { hidden } = fieldsOf(body);
    if (typeof hidden !== 'boolean') throw new BadRequestException('가릴지 다시 보일지 골라 주세요.');
    this.require(id);
    this.worldcups.setHidden(id, hidden);
  }

  private require(id: string) {
    const worldcup = this.worldcups.find(id);
    if (!worldcup) throw new NotFoundException('지워졌거나 없는 월드컵이에요.');
    return worldcup;
  }
}
