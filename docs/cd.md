# CD: main에 머지하면 서버가 자동으로 새 버전이 되게 하기

## 한 줄 요약

> main에 머지 → GitHub Actions가 AWS에게 "덕점판 서버를 이 버전으로 바꿔 줘"라고 부탁 → AWS가 서버에 전달 → 서버가 새 이미지를 받아서 다시 켬

## 전체 흐름

```text
main 머지
  │
  ├─ verify   : 타입 검사, 테스트, 빌드                      (ci.yml)
  ├─ publish  : Docker 이미지를 GHCR에 올림                  (ci.yml)
  └─ deploy   : 서버에 새 버전 배포                           (deploy.yml)
        ① GitHub이 "나 덕점판 배포 작업이야" 증명서를 냄       ← OIDC
        ② AWS가 확인하고 1시간짜리 임시 권한을 빌려줌
        ③ 그 권한으로 "서버에서 배포 스크립트 실행해" 명령       ← SSM
        ④ 서버가 명령을 받아 deploy/server-deploy.sh 실행
        ⑤ 사이트가 응답하는지 확인
```

## 두 용어만 알면 돼요

| 용어 | 쉬운 말 | 비유 |
|---|---|---|
| **OIDC** | AWS 비밀 키를 GitHub에 저장하지 않고, **GitHub이 보증해 주는 증명서**로 잠깐 권한을 빌리는 방법 | "Google로 로그인"처럼, 믿을 만한 곳이 신분을 보증해 줌 |
| **SSM** | AWS가 내 서버에 **명령을 대신 전달**해 주는 기능. 서버가 먼저 AWS에 "나한테 온 일 있어?" 하고 물어보는 방식이라 **포트를 열 필요가 없음** | 문은 잠가 두고 관리실 방송으로 지시받기 |

그래서 **비밀 키는 어디에도 저장되지 않고, 서버 문(SSH 22번)도 닫혀 있어요.**

## 파일

| 파일 | 하는 일 |
|---|---|
| `.github/workflows/ci.yml` | 맨 아래 `deploy` 작업이 `deploy.yml`을 불러요. 저장소 변수 `EC2_INSTANCE_ID`가 없으면 건너뛰어요 |
| `.github/workflows/deploy.yml` | 위 흐름의 ①~⑤. Actions 화면에서 직접 실행해서 **원하는 버전(롤백)**으로 배포할 수도 있어요 |
| `deploy/server-deploy.sh` | 서버에서 실행돼요. `.env`의 `IMAGE_TAG`를 바꾸고 `docker compose pull` → `up -d`. 이미지 받기에 실패하면 원래 버전으로 되돌려요 |
| `infra/aws/cd-setup.yaml` | AWS 권한 설정을 파일로 적은 것 (CloudFormation). 콘솔에서 한 번 올리면 아래 3가지가 만들어져요 |

`cd-setup.yaml`이 만드는 것:
1. **GitHub OIDC 공급자**: "GitHub 증명서는 믿는다"는 등록
2. **배포 역할** `deokjeompan-github-deploy`: 이 저장소의 production 배포 작업만 빌릴 수 있고, **덕점판 서버 한 대에 명령 보내기만** 할 수 있음
3. **EC2 역할** `deokjeompan-ec2`: 서버가 SSM 명령을 받을 수 있게 함

## 처음 한 번만 하는 설정 (서울 리전)

1. **인스턴스 ID 확인**: EC2 → 인스턴스 → `deokjeompan` → 인스턴스 ID (`i-...`)
2. **CloudFormation 스택 만들기**: CloudFormation → 스택 생성 → 새 리소스 사용(표준) → 템플릿 파일 업로드(`infra/aws/cd-setup.yaml`) → 스택 이름 `deokjeompan-cd`, InstanceId 선택 → 맨 아래 "IAM 리소스를 생성할 수 있음을 승인" 체크 → 제출. 끝나면 **출력** 탭의 `DeployRoleArn` 복사
3. **서버에 역할 붙이기**: EC2 → 인스턴스 선택 → 작업 → 보안 → IAM 역할 수정 → `deokjeompan-ec2`. 5~10분 뒤 Systems Manager → Fleet Manager에 서버가 보이면 성공
4. **GitHub 저장소 변수 3개**: Settings → Secrets and variables → Actions → **Variables**
   - `AWS_DEPLOY_ROLE_ARN` = 2번의 `DeployRoleArn`
   - `EC2_INSTANCE_ID` = 1번의 인스턴스 ID
   - `SITE_HOST` = 사이트 주소 (예: `54-181-0-164.sslip.io`)

## 롤백

Actions → **Deploy** → Run workflow → 예전 커밋 SHA(40자리)를 넣고 실행. 이미지는 이미 GHCR에 있어서 배포만 다시 해요.

## 문제가 생기면

- **"Not authorized to perform sts:AssumeRoleWithWebIdentity"**: `AWS_DEPLOY_ROLE_ARN` 값이 맞는지, 스택의 GitHubRepository가 `yoonsooho/deokjeompan`인지 확인
- **SSM 명령이 `InvalidInstanceId`로 실패**: 3번(역할 붙이기)이 안 됐거나 아직 Fleet Manager에 서버가 안 보이는 상태
- **서버 출력에 에러**: Actions 로그의 "서버 출력" 부분에 서버에서 실행된 결과가 그대로 나와요
