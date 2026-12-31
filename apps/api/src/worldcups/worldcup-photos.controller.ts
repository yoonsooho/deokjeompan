import { BadRequestException, Controller, ForbiddenException, Get, Headers, NotFoundException, Param, PayloadTooLargeException, Post, Req, Res, StreamableFile } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { WorldcupPhotoUsage } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { RateLimiter } from '../common/rate-limiter.service';
import { toStoredPhoto } from './photo-file';
import { WorldcupPhotosService } from './worldcup-photos.service';

const maxUpload = 1024 * 1024;

@Controller()
export class WorldcupPhotosController {
  constructor(
    private readonly accounts: AccountsService,
    private readonly photos: WorldcupPhotosService,
    private readonly limiter: RateLimiter,
  ) {}

  /** 본문은 사진 파일 그대로다. 로그인, 크기, 남은 자리를 확인한 뒤에야 읽고 변환한다. */
  @Post('worldcup-photos')
  async upload(@Headers('authorization') authorization: string | undefined, @Req() request: IncomingMessage) {
    const { id } = this.accounts.requireAccount(authorization);
    if (Number(request.headers['content-length']) > maxUpload) throw tooLarge();
    this.photos.requireRoom();
    // 한꺼번에 보내도 빠져나가지 못하게 읽기 전에 센다. 변환에 실패한 것도 서버가 한 일이라 센다.
    this.limiter.use('worldcupPhoto', id);
    const photo = await toStoredPhoto(await readBody(request));
    // 변환하는 사이 탈퇴했거나 로그아웃했을 수 있다.
    this.accounts.requireAccount(authorization);
    return { id: this.photos.save(id, photo) };
  }

  @Get('worldcup-photos/:id')
  view(@Param('id') id: string, @Headers('authorization') authorization: string | undefined, @Res({ passthrough: true }) response: ServerResponse) {
    const photo = this.photos.view(id, this.accounts.findAccount(authorization));
    if (!photo) throw new NotFoundException('사진을 찾을 수 없어요.');
    response.setHeader('Cache-Control', photo.open ? 'public, max-age=3600' : 'private, no-store');
    response.setHeader('X-Content-Type-Options', 'nosniff');
    return new StreamableFile(photo.data, { type: 'image/webp', length: photo.data.length });
  }

  @Get('admin/worldcup-photos')
  usage(@Headers('authorization') authorization?: string): WorldcupPhotoUsage {
    if (!this.accounts.isAdmin(this.accounts.requireAccount(authorization))) throw new ForbiddenException('관리자만 사용할 수 있어요.');
    return this.photos.usage();
  }
}

const tooLarge = () => new PayloadTooLargeException('사진이 너무 커요. 1MB보다 작게 줄여서 올려 주세요.');

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    // 도중에 그만 읽어도 연결은 끊지 않는다. 끊으면 너무 크다는 답을 받지 못한다.
    for await (const chunk of request.iterator({ destroyOnReturn: false }) as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > maxUpload) break;
      chunks.push(chunk);
    }
  } catch {
    throw new BadRequestException('사진을 받다가 끊겼어요. 다시 올려 주세요.');
  }
  if (size > maxUpload) {
    request.resume();
    throw tooLarge();
  }
  return Buffer.concat(chunks);
}
