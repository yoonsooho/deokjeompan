import { BadGatewayException, Injectable, Logger } from '@nestjs/common';
import { createTransport } from 'nodemailer';

/** 메일 보내기. 환경변수 SMTP_URL이 있을 때만 켜진다. 예: smtps://아이디%40gmail.com:앱비밀번호@smtp.gmail.com */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  /** 보내는 주소. 따로 정하지 않으면 메일 계정의 주소를 쓴다. */
  readonly address = process.env.MAIL_FROM || (process.env.SMTP_URL ? decodeURIComponent(new URL(process.env.SMTP_URL).username) : '');
  private readonly transport = process.env.SMTP_URL
    ? createTransport(process.env.SMTP_URL, { from: { name: '덕점판', address: this.address }, textEncoding: 'base64' })
    : null;

  get enabled() {
    return this.transport !== null;
  }

  async send(to: string, subject: string, text: string, attachment?: { filename: string; content: Buffer }) {
    try {
      await this.transport?.sendMail({ to: { name: '', address: to }, subject, text, attachments: attachment && [attachment] });
    } catch (error) {
      // 받는 사람 주소가 기록에 남지 않게 오류 종류만 적는다.
      this.logger.error(`메일 보내기 실패: ${(error as { code?: string }).code ?? 'UNKNOWN'}`);
      throw new BadGatewayException('메일을 보내지 못했어요. 주소를 확인하고 잠시 후 다시 해 주세요.');
    }
  }
}
