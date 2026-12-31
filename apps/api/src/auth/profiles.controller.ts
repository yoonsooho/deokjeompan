import { Controller, Get, NotFoundException, Param, Query } from '@nestjs/common';
import type { Profile } from '@cutlog/contracts';
import { AccountsService } from './accounts.service';
import { BadgesService } from '../quiz/badges.service';
import { BoardService } from '../board/board.service';

/** 누구나 볼 수 있는 회원 프로필. 로그인 아이디와 내 애니 목록은 내보내지 않는다. */
@Controller('profiles')
export class ProfilesController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly badges: BadgesService,
    private readonly board: BoardService,
  ) {}

  @Get(':nickname')
  profile(@Param('nickname') nickname: string, @Query('page') page?: string): Profile {
    const account = this.accounts.findByNickname(nickname);
    if (!account) throw new NotFoundException('회원을 찾을 수 없어요.');
    const { me } = this.badges.ranking(account.id);
    return {
      nickname: account.nickname,
      ranking: me && { rank: me.rank, score: me.score },
      badges: this.badges.list(account.id),
      board: this.board.list({ accountId: account.id, page: /^\d{1,6}$/.test(page ?? '') ? Math.max(1, Number(page)) : 1 }),
    };
  }
}
