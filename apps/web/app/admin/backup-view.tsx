import { Download, RotateCcw } from 'lucide-react';
import type { BackupStatus } from '@cutlog/contracts';

export function BackupView({ status }: { status: BackupStatus }) {
  return <div className="backup-view">
    <section aria-labelledby="backup-title">
      <h2 id="backup-title">백업 받기</h2>
      <p>회원, 글, 리뷰, 작품, 퀴즈를 파일 하나로 내려받아요. 회원 정보가 들어 있어서 비밀번호로 잠가요.</p>
      <form action="/admin/backup" method="post">
        <label className="field">백업 비밀번호
          <input type="password" name="password" autoComplete="new-password" minLength={9} maxLength={128} required />
        </label>
        <p className="form-help">9자 이상으로 정해 주세요. <strong>잊어버리면 백업을 열 수 없어요.</strong></p>
        <button className="button button-primary" type="submit"><Download size={16} aria-hidden="true" /> 백업 받기</button>
      </form>
    </section>
    <section aria-labelledby="daily-title">
      <h2 id="daily-title">매일 자동 백업: {status.daily ? '켜짐' : '꺼짐'}</h2>
      <p>{status.daily ? '매일 새벽 5시에 덕점판 메일함으로 백업을 보내요.' : '서버에 메일 계정과 백업 비밀번호를 적으면 켜져요. 방법은 docs/backup.md에 있어요.'}</p>
    </section>
    <section aria-labelledby="restore-title">
      <h2 id="restore-title">되살리기</h2>
      <p>백업 파일에 있던 때로 돌아가요. <strong>그 뒤에 생긴 회원과 글은 사라져요.</strong> 끝나면 백업에 있던 아이디로 다시 로그인해 주세요.</p>
      <form action="/admin/backup/restore" method="post" encType="multipart/form-data">
        <label className="field">백업 파일
          <input type="file" name="file" accept=".duckbackup" required />
        </label>
        <label className="field">그 백업의 비밀번호
          <input type="password" name="password" autoComplete="off" required />
        </label>
        <label className="checkbox"><input type="checkbox" required /> 지금 데이터가 백업 내용으로 바뀌는 것을 확인했어요.</label>
        <button className="button button-ghost" type="submit"><RotateCcw size={16} aria-hidden="true" /> 되살리기</button>
      </form>
    </section>
  </div>;
}
