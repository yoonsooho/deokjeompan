# 백업과 되살리기

- `backup.controller.ts` 관리자가 백업 받기, 되살리기
- `backup.service.ts` DB 복사, 매일 새벽 5시 메일 백업(`SMTP_URL`과 `BACKUP_PASSWORD`가 있을 때만), 되살리기 준비
- `backup-file.ts` 압축하고 암호 걸기

## 지킬 것
- 켜져 있는 DB를 바로 덮어쓰지 않는다. DB 옆에 `.restore`로 두고 서버를 다시 켜면 `common/database.ts`가 바꾼다. 원래 DB는 `.before-restore`로 남긴다.
- 백업에는 회원 정보가 있으므로 암호 없이 밖으로 내보내지 않는다.
- `backup-file.ts`의 파일 모양을 바꾸면 예전 백업을 못 연다. 바꿔야 하면 맨 앞 표시를 새로 만들고 예전 것도 읽게 한다.
