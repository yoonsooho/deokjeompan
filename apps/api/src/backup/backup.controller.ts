import { BadRequestException, Body, Controller, ForbiddenException, Get, Headers, HttpCode, PayloadTooLargeException, Post, Req, StreamableFile } from '@nestjs/common';
import type { IncomingMessage } from 'node:http';
import type { BackupStatus } from '@cutlog/contracts';
import { AccountsService } from '../auth/accounts.service';
import { BackupService, backupName } from './backup.service';

/** 되살릴 때 받는 가장 큰 파일. 사진 한도(worldcups의 maxPhotoBytes)를 늘리려면 이것부터 늘려야 한다. */
const maxUpload = 100 * 1024 * 1024;

@Controller('admin/backup')
export class BackupController {
  constructor(private readonly accounts: AccountsService, private readonly backups: BackupService) {}

  @Get()
  status(@Headers('authorization') authorization: string | undefined): BackupStatus {
    this.requireAdmin(authorization);
    return { daily: this.backups.daily, sizeBytes: this.backups.size(), maxBytes: maxUpload };
  }

  @Post()
  @HttpCode(200)
  async create(@Headers('authorization') authorization: string | undefined, @Body() body: unknown) {
    this.requireAdmin(authorization);
    const password = typeof body === 'object' && body !== null ? (body as Record<string, unknown>).password : undefined;
    if (typeof password !== 'string' || password.length < 9 || password.length > 128) {
      throw new BadRequestException('백업 비밀번호는 9자 이상으로 정해 주세요.');
    }
    return new StreamableFile(await this.backups.create(password), { type: 'application/octet-stream', disposition: `attachment; filename="${backupName()}"` });
  }

  /** 본문은 백업 파일 그대로, 비밀번호는 x-backup-password에 encodeURIComponent로 받는다. */
  @Post('restore')
  @HttpCode(204)
  async restore(
    @Headers('authorization') authorization: string | undefined,
    @Headers('x-backup-password') password: string | undefined,
    @Req() request: IncomingMessage,
  ) {
    this.requireAdmin(authorization);
    await this.backups.prepareRestore(await readBody(request), decode(password));
    this.backups.restart();
  }

  private requireAdmin(authorization: string | undefined) {
    if (!this.accounts.isAdmin(this.accounts.requireAccount(authorization))) throw new ForbiddenException('관리자만 사용할 수 있어요.');
  }
}

function decode(value = '') {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > maxUpload) throw new PayloadTooLargeException('백업 파일이 너무 커요.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
