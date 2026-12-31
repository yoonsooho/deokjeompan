import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post } from '@nestjs/common';
import type { Report, ReportKind, ReportReason } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { hiddenTierMessage } from '../tiers/tiers.service';
import { hiddenMessage } from '../worldcups/worldcups.service';
import { ReportsService } from './reports.service';

// Record라서 이유가 늘었는데 여기에 빠뜨리면 컴파일되지 않는다.
const reasons: Record<ReportReason, true> = { '욕설·비방': true, 스포일러: true, '광고·도배': true, '음란·불쾌한 내용': true, 기타: true };

function parseKind(value: unknown): ReportKind {
  if (value !== 'reviews' && value !== 'posts' && value !== 'comments' && value !== 'worldcups' && value !== 'tiers') throw new BadRequestException('신고할 대상을 확인해 주세요.');
  return value;
}

@Controller()
export class ReportsController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly reports: ReportsService,
    private readonly limiter: RateLimiter,
  ) {}

  @Post('reports')
  @HttpCode(204)
  create(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const account = this.accounts.requireAccount(authorization);
    const { kind: rawKind, id, reason } = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>;
    const kind = parseKind(rawKind);
    if (typeof reason !== 'string' || !Object.hasOwn(reasons, reason)) throw new BadRequestException('신고 이유를 골라 주세요.');
    const target = typeof id === 'string' ? this.reports.target(kind, id) : null;
    if (!target) throw new NotFoundException('이미 지워진 내용이에요.');
    if (target.authorId === account.id) throw new BadRequestException('내가 쓴 내용은 신고할 수 없어요.');
    if (target.hidden) throw new ForbiddenException(kind === 'tiers' ? hiddenTierMessage : hiddenMessage);
    this.limiter.use('report', account.id);
    this.reports.add(kind, id as string, account.id, reason);
  }

  @Get('admin/reports')
  list(@Headers('authorization') authorization?: string): Report[] {
    this.requireAdmin(authorization);
    return this.reports.list();
  }

  /** 문제가 없으면 신고만 닫는다. */
  @Delete('admin/reports/:kind/:id')
  @HttpCode(204)
  dismiss(@Headers('authorization') authorization: string | undefined, @Param('kind') kind: string, @Param('id') id: string) {
    this.requireAdmin(authorization);
    this.reports.dismiss(parseKind(kind), id);
  }

  /** 신고된 내용을 지운다. */
  @Delete('admin/reports/:kind/:id/content')
  @HttpCode(204)
  remove(@Headers('authorization') authorization: string | undefined, @Param('kind') kind: string, @Param('id') id: string) {
    this.requireAdmin(authorization);
    this.reports.removeTarget(parseKind(kind), id);
  }

  private requireAdmin(authorization: string | undefined) {
    if (!this.accounts.isAdmin(this.accounts.requireAccount(authorization))) throw new ForbiddenException('관리자만 사용할 수 있어요.');
  }
}
