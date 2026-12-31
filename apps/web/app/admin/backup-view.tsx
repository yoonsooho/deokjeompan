import { Download, RotateCcw } from 'lucide-react';
import type { BackupStatus, WorldcupPhotoUsage } from '@cutlog/contracts';
import { BackupForm } from './backup-form';

const megabytes = (bytes: number) => (bytes / 1024 / 1024).toFixed(1);

export function BackupView({ status, photos }: { status: BackupStatus; photos: WorldcupPhotoUsage | null }) {
  return <div className="backup-view">
    <section aria-labelledby="backup-title">
      <h2 id="backup-title">백업 받기</h2>
      <p>회원, 글, 리뷰, 작품, 퀴즈, 월드컵, 티어표와 사진을 파일 하나로 내려받아요. 회원 정보가 들어 있어서 비밀번호로 잠가요.</p>
      {status.sizeBytes > status.maxBytes && <p className="form-status error">백업이 {Math.round(status.maxBytes / 1024 / 1024)}MB를 넘을 수 있어요. 넘으면 되살릴 수 없으니, 필요 없는 월드컵이나 티어표를 지워 사진을 줄여 주세요.</p>}
      <BackupForm>
        <label className="field">백업 비밀번호
          <input type="password" name="password" autoComplete="new-password" minLength={9} maxLength={128} required />
        </label>
        <p className="form-help">9자 이상으로 정해 주세요. <strong>잊어버리면 백업을 열 수 없어요.</strong></p>
        <button className="button button-primary" type="submit"><Download size={16} aria-hidden="true" /> 백업 받기</button>
      </BackupForm>
    </section>
    <section aria-labelledby="daily-title">
      <h2 id="daily-title">매일 자동 백업: {status.daily ? '켜짐' : '꺼짐'}</h2>
      <p>{status.daily ? '매일 새벽 5시에 덕점판 메일함으로 백업을 보내요. 월드컵과 티어표 사진은 커서 메일에는 넣지 않아요. 메일 백업으로 되살리면 사진 자리에 이름 첫 글자가 나와요.' : '서버에 메일 계정과 백업 비밀번호를 적으면 켜져요. 방법은 docs/backup.md에 있어요.'}</p>
    </section>
    <section aria-labelledby="photos-title">
      <h2 id="photos-title">월드컵과 티어표 사진</h2>
      {photos ? <>
        <p>{megabytes(photos.maxBytes)}MB 중 {megabytes(photos.usedBytes)}MB를 썼어요.</p>
        <progress className="photo-usage" aria-label="월드컵과 티어표 사진이 쓴 양" max={photos.maxBytes} value={photos.usedBytes} />
        <p className="form-help">다 차면 새 사진만 막히고, 월드컵과 티어표는 사진 없이 만들 수 있어요.</p>
      </> : <p>쓴 양을 불러오지 못했어요. 잠시 후 다시 열어 주세요.</p>}
    </section>
    <section aria-labelledby="restore-title">
      <h2 id="restore-title">되살리기</h2>
      <p>백업 파일에 있던 때로 돌아가요. <strong>그 뒤에 생긴 회원과 글은 사라져요.</strong> 끝나면 백업에 있던 아이디로 다시 로그인해 주세요.</p>
      <form action="/admin/backup/restore" method="post" encType="multipart/form-data">
        <label className="field">백업 파일
          <input type="file" name="file" required />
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
