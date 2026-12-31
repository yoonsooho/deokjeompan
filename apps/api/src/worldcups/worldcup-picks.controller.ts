import { BadRequestException, Body, Controller, Get, Headers, Param, Put } from '@nestjs/common';
import type { WorldcupPicks, WorldcupResults } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { BoardService } from '../board/board.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { WorldcupPicksService } from './worldcup-picks.service';
import { hiddenMessage } from './worldcups.service';

/** 웹 서버가 쿠키에서 꺼내 보내는 브라우저 번호. 모양이 맞지 않으면 없는 것으로 본다. */
const parseGuest = (value: string | undefined) =>
  value && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value) ? value : null;

/** 월드컵 하나의 결과. id는 회원이 만든 월드컵의 id이거나 최강자 월드컵의 strongest다. */
@Controller('worldcups/:id')
export class WorldcupPicksController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly picks: WorldcupPicksService,
    private readonly board: BoardService,
    private readonly limiter: RateLimiter,
  ) {}

  @Get('results')
  results(@Param('id') id: string, @Headers('authorization') authorization?: string, @Headers('x-guest-id') guest?: string): WorldcupResults {
    const account = this.accounts.findAccount(authorization);
    const { candidateIds, hidden } = this.picks.require(id, account, hiddenMessage);
    return {
      ...this.picks.summary(id, candidateIds, { account, guestId: parseGuest(guest) }),
      commentCount: this.board.commentCount('worldcups', id),
      comments: this.board.comments('worldcups', id, account, account !== null && this.accounts.isAdmin(account)),
      canComment: account !== null && !hidden,
    };
  }

  /** 끝까지 해서 나온 1등을 저장한다. 가입하지 않아도 된다. */
  @Put('pick')
  pick(
    @Param('id') id: string,
    @Body() body: unknown,
    @Headers('authorization') authorization?: string,
    @Headers('x-guest-id') guest?: string,
    @Headers('x-client-ip') client = 'unknown',
  ): WorldcupPicks {
    const voter = { account: this.accounts.findAccount(authorization), guestId: parseGuest(guest) };
    const candidateId = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).candidateId : undefined;
    if (typeof candidateId !== 'string') throw new BadRequestException('뽑은 후보를 확인해 주세요.');
    if (!voter.account && !voter.guestId) throw new BadRequestException('선택을 저장할 수 없어요. 화면을 새로 열어 주세요.');
    this.limiter.use('worldcupPick', client);
    this.picks.save(id, voter, candidateId);
    const { candidateIds } = this.picks.require(id, voter.account, hiddenMessage);
    return { ...this.picks.summary(id, candidateIds, voter), commentCount: this.board.commentCount('worldcups', id) };
  }
}
