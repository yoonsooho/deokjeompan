import { BadRequestException, Body, Controller, Get, Headers, HttpCode, NotFoundException, Post } from '@nestjs/common';
import type { SignupOptions, Viewer } from '@cutlog/contracts';
import { AccountsService } from './accounts.service';
import { BadgesService } from '../quiz/badges.service';
import { BoardService } from '../board/board.service';
import { CatalogService } from '../anime/catalog.service';
import { EmailCodesService, parseEmail } from './email-codes.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { ReportsService } from '../board/reports.service';
import { ReviewsService } from '../reviews/reviews.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly badges: BadgesService,
    private readonly board: BoardService,
    private readonly limiter: RateLimiter,
    private readonly reviews: ReviewsService,
    private readonly catalog: CatalogService,
    private readonly reports: ReportsService,
    private readonly emailCodes: EmailCodesService,
  ) {}

  /** 가입 화면에 이메일 칸을 보여줄지 */
  @Get('signup')
  signup(): SignupOptions {
    return { emailRequired: this.emailCodes.required };
  }

  @Post('email-code')
  @HttpCode(204)
  async emailCode(@Body() value: unknown, @Headers('x-client-ip') client = 'unknown') {
    if (!this.emailCodes.required) throw new NotFoundException('이메일 인증을 쓰지 않아요.');
    const email = parseEmail(value);
    this.limiter.check('emailCodeByAddress', email);
    this.limiter.check('emailCodeShared', 'all');
    this.limiter.use('emailCode', client);
    this.limiter.record('emailCodeByAddress', email);
    this.limiter.record('emailCodeShared', 'all');
    await this.emailCodes.send(email);
  }

  @Post('register')
  async register(@Body() value: unknown, @Headers('x-client-ip') client = 'unknown') {
    this.limiter.check('register', client);
    const emailHash = this.emailCodes.required ? this.emailCodes.verify(value) : null;
    const session = await this.accounts.register(value, emailHash);
    if (emailHash) this.emailCodes.remove(emailHash);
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

  @Post('nickname')
  @HttpCode(204)
  nickname(@Headers('authorization') authorization: string | undefined, @Body() value: unknown) {
    const account = this.accounts.requireAccount(authorization);
    this.limiter.check('rename', account.id);
    this.accounts.rename(account, value);
    this.limiter.record('rename', account.id);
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

  /** 회원 탈퇴. 비밀번호를 한 번 더 확인하고 계정과 쓴 내용을 모두 지운다. */
  @Post('withdraw')
  @HttpCode(204)
  async withdraw(@Headers('authorization') authorization: string | undefined, @Body() value: unknown) {
    const account = this.accounts.requireAccount(authorization);
    // 관리자 아이디가 비면 다른 사람이 그 아이디로 가입해 관리자가 될 수 있다.
    if (this.accounts.isAdmin(account)) throw new BadRequestException('관리자 계정은 탈퇴할 수 없어요.');
    const password = (value as Record<string, unknown> | undefined)?.password;
    this.limiter.use('loginFailure', account.id);
    await this.accounts.verifyPassword(account.id, typeof password === 'string' ? password : '');
    this.accounts.withdraw(account.id, () => {
      this.reviews.removeAllBy(account.id);
      this.board.removeAllBy(account.id);
      this.catalog.forgetContributor(account.id);
    });
    this.limiter.clear('loginFailure', account.id);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Headers('authorization') authorization?: string) {
    this.accounts.logout(authorization);
  }

  @Get('me')
  me(@Headers('authorization') authorization?: string): Viewer {
    const account = this.accounts.requireAccount(authorization);
    return {
      ...account, unread: this.board.unreadCount(account.id),
      openReports: this.accounts.isAdmin(account) ? this.reports.list().length : null,
    };
  }

  @Get('badges')
  myBadges(@Headers('authorization') authorization?: string) {
    return this.badges.list(this.accounts.requireAccount(authorization).id);
  }
}
