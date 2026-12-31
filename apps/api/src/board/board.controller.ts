import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Headers, HttpCode, NotFoundException, Param, Post, Put, Query } from '@nestjs/common';
import type { BoardDetail, BoardKind, BoardPage, CommentKind, Notification, ReviewLikers } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { BoardService } from './board.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { WorldcupPicksService } from '../worldcups/worldcup-picks.service';

function parseKind(value: string): BoardKind {
  if (value !== 'reviews' && value !== 'posts') throw new NotFoundException('글을 찾을 수 없어요.');
  return value;
}

function parseNumber(value: string | undefined): number | undefined {
  return typeof value === 'string' && /^\d{1,6}$/.test(value) ? Number(value) : undefined;
}

function text(value: unknown, field: string, label: string, max: number) {
  const raw = typeof value === 'object' && value !== null ? (value as Record<string, unknown>)[field] : undefined;
  const result = typeof raw === 'string' ? raw.replace(/\r\n/g, '\n').trim() : '';
  // 폭이 없거나 빈칸처럼 보이는 글자만 있으면 빈 글이다.
  const visible = /[^\p{Cc}\p{Cf}\p{Z}\u115f\u1160\u2800\u3164\uffa0]/u.test(result);
  if (!visible || result.length > max) throw new BadRequestException(`${label} 1~${max}자로 입력해 주세요.`);
  return result;
}

const postInput = (body: unknown) => [text(body, 'title', '제목을', 80), text(body, 'body', '내용을', 5000)] as const;

@Controller('board')
export class BoardController {
  constructor(
    private readonly board: BoardService,
    private readonly accounts: AccountsService,
    private readonly limiter: RateLimiter,
    private readonly picks: WorldcupPicksService,
  ) {}

  /** type이 reviews면 애니 리뷰, posts면 자유게시판, 없으면 둘 다 */
  @Get()
  list(
    @Query('type') type?: string,
    @Query('anime') anime?: string,
    @Query('episode') episode?: string,
    @Query('q') query?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
  ): BoardPage {
    return this.board.list({
      kind: type === 'reviews' || type === 'posts' ? type : undefined,
      anime: typeof anime === 'string' && anime ? anime : undefined,
      episode: parseNumber(episode),
      popular: sort === 'popular',
      query: typeof query === 'string' ? query.trim().slice(0, 100) : undefined,
      page: Math.max(1, parseNumber(page) ?? 1),
    });
  }

  /** 내가 쓴 리뷰와 글 */
  @Get('mine')
  mine(@Headers('authorization') authorization?: string, @Query('type') type?: string, @Query('page') page?: string): BoardPage {
    return this.board.list({
      accountId: this.accounts.requireAccount(authorization).id,
      kind: type === 'reviews' || type === 'posts' ? type : undefined,
      page: Math.max(1, parseNumber(page) ?? 1),
    });
  }

  @Get('notifications')
  notifications(@Headers('authorization') authorization?: string): Notification[] {
    return this.board.notifications(this.accounts.requireAccount(authorization).id);
  }

  @Post('notifications/seen')
  @HttpCode(204)
  seen(@Headers('authorization') authorization?: string) {
    this.board.markNewsSeen(this.accounts.requireAccount(authorization).id);
  }

  @Put(':kind/:id/like')
  @HttpCode(204)
  like(@Param('kind') kind: string, @Param('id') id: string, @Headers('authorization') authorization?: string) {
    this.setLike(kind, id, authorization, true);
  }

  @Delete(':kind/:id/like')
  @HttpCode(204)
  unlike(@Param('kind') kind: string, @Param('id') id: string, @Headers('authorization') authorization?: string) {
    this.setLike(kind, id, authorization, false);
  }

  /** 리뷰에 좋아요를 누른 회원. 로그인한 회원에게만 보여 준다. */
  @Get('reviews/:id/likes')
  likers(@Param('id') id: string, @Headers('authorization') authorization?: string): ReviewLikers {
    this.accounts.requireAccount(authorization);
    this.requireItem('reviews', id);
    return this.board.likers('reviews', id);
  }

  @Get(':kind/:id')
  detail(@Param('kind') value: string, @Param('id') id: string, @Headers('authorization') authorization?: string): BoardDetail {
    const kind = parseKind(value);
    const item = this.requireItem(kind, id);
    const viewer = this.accounts.findAccount(authorization);
    const admin = viewer !== null && this.accounts.isAdmin(viewer);
    const canEdit = kind === 'posts' && viewer !== null && this.board.postAuthor(id) === viewer.id;
    return {
      item, canEdit,
      liked: viewer !== null && this.board.liked(kind, id, viewer.id),
      canDelete: canEdit || (kind === 'posts' && admin),
      comments: this.board.comments(kind, id, viewer, admin),
    };
  }

  @Post('posts')
  create(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const account = this.accounts.requireAccount(authorization);
    const input = postInput(body);
    this.limiter.use('post', account.id);
    return { id: this.board.createPost(account, ...input) };
  }

  @Put('posts/:id')
  @HttpCode(204)
  update(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    const account = this.accounts.requireAccount(authorization);
    this.requireItem('posts', id);
    if (this.board.postAuthor(id) !== account.id) throw new ForbiddenException('내가 쓴 글만 수정할 수 있어요.');
    this.board.updatePost(id, ...postInput(body));
  }

  @Delete('posts/:id')
  @HttpCode(204)
  remove(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    this.requireOwner(this.board.postAuthor(id), authorization, '글');
    this.board.removePost(id);
  }

  @Post(':kind/:id/comments')
  comment(
    @Param('kind') value: string,
    @Param('id') id: string,
    @Headers('authorization') authorization: string | undefined,
    @Body() body: unknown,
  ) {
    const account = this.accounts.requireAccount(authorization);
    const kind = value === 'worldcups' ? value : parseKind(value);
    if (kind === 'worldcups') this.picks.requireOpen(id, account, '가려진 월드컵에는 댓글을 남길 수 없어요.');
    else this.requireItem(kind, id);
    const comment = text(body, 'body', '댓글을', 500);
    const parentId = this.replyParent(kind, id, body);
    this.limiter.use('comment', account.id);
    return { id: this.board.addComment(kind, id, account, comment, parentId) };
  }

  @Delete('comments/:id')
  @HttpCode(204)
  removeComment(@Param('id') id: string, @Headers('authorization') authorization?: string) {
    const comment = this.board.findComment(id);
    this.requireOwner(comment?.accountId ?? null, authorization, '댓글');
    if (comment) this.board.removeComment(comment);
  }

  /** 답글이면 묶음의 맨 위 댓글 id. 답글에 단 답글도 같은 묶음으로 모은다. */
  private replyParent(kind: CommentKind, targetId: string, body: unknown): string | null {
    const parentId = (body as Record<string, unknown>).parentId;
    if (parentId === undefined || parentId === null) return null;
    const parent = typeof parentId === 'string' ? this.board.findComment(parentId) : null;
    if (!parent || parent.kind !== kind || parent.targetId !== targetId) throw new NotFoundException('답글을 달 댓글이 없어요.');
    return parent.parentId ?? parent.id;
  }

  private setLike(value: string, id: string, authorization: string | undefined, liked: boolean) {
    const account = this.accounts.requireAccount(authorization);
    const kind = parseKind(value);
    this.requireItem(kind, id);
    this.board.setLike(kind, id, account.id, liked);
  }

  private requireItem(kind: BoardKind, id: string) {
    const item = this.board.find(kind, id);
    if (!item) throw new NotFoundException('글을 찾을 수 없어요.');
    return item;
  }

  /** 쓴 사람이나 관리자만 지울 수 있다. */
  private requireOwner(author: string | null, authorization: string | undefined, label: string) {
    const account = this.accounts.requireAccount(authorization);
    if (!author) throw new NotFoundException(`${label}을 찾을 수 없어요.`);
    if (author !== account.id && !this.accounts.isAdmin(account)) throw new ForbiddenException(`내가 쓴 ${label}만 지울 수 있어요.`);
  }
}
