import { Body, Controller, Get, Headers, HttpCode, Post } from '@nestjs/common';
import type { Viewer } from '@cutlog/contracts';
import { AccountsService } from './accounts.service';
import { BadgesService } from './badges.service';
import { BoardService } from './board.service';
import { RateLimiter } from './rate-limiter.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly badges: BadgesService,
    private readonly board: BoardService,
    private readonly limiter: RateLimiter,
  ) {}

  @Post('register')
  async register(@Body() value: unknown, @Headers('x-client-ip') client = 'unknown') {
    this.limiter.check('register', client);
    const session = await this.accounts.register(value);
    this.limiter.record('register', client);
    return session;
  }

  @Post('login')
  @HttpCode(200)
  async login(@Body() value: unknown, @Headers('x-client-ip') client = 'unknown') {
    const username = String((value as Record<string, unknown> | undefined)?.username ?? '').trim().toLowerCase().slice(0, 24);
    // 아이디만으로 세면 남이 일부러 틀려서 내 로그인을 막을 수 있으니 접속한 곳과 함께 센다.
    const who = `${client}|${username}`;
    // 동시에 여러 번 보내도 빠져나가지 못하게 비밀번호를 확인하기 전에 먼저 세고, 맞으면 되돌린다.
    this.limiter.check('loginFailureByClient', client);
    this.limiter.use('loginFailure', who);
    this.limiter.record('loginFailureByClient', client);
    const session = await this.accounts.login(value);
    this.limiter.clear('loginFailure', who);
    this.limiter.undo('loginFailureByClient', client);
    return session;
  }

  @Post('password')
  @HttpCode(204)
  async password(@Headers('authorization') authorization: string | undefined, @Body() value: unknown) {
    const { id } = this.accounts.requireAccount(authorization);
    const fields = typeof value === 'object' && value !== null ? value as Record<string, unknown> : {};
    const [current, next] = [fields.current, fields.next].map((field) => typeof field === 'string' ? field : '');
    this.limiter.use('loginFailure', id);
    await this.accounts.changePassword(authorization, current, next);
    this.limiter.clear('loginFailure', id);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Headers('authorization') authorization?: string) {
    this.accounts.logout(authorization);
  }

  @Get('me')
  me(@Headers('authorization') authorization?: string): Viewer {
    const account = this.accounts.requireAccount(authorization);
    return { ...account, unread: this.board.unreadCount(account.id) };
  }

  @Get('badges')
  myBadges(@Headers('authorization') authorization?: string) {
    return this.badges.list(this.accounts.requireAccount(authorization).id);
  }
}
