# 서버 내리고 다시 올리기

`infra/aws/server.yaml` 하나로 서버와 자동 배포 권한을 만들고, 지울 때도 한 번에 지웁니다.

> 이 템플릿은 문법 검사까지만 했고 실제 AWS에서는 아직 만들어 보지 않았어요. 처음 쓸 때 실패하면 스택의 **이벤트** 탭에 나온 메시지를 확인하세요.

## 다시 올리기

1. AWS 콘솔(서울) → **CloudFormation → 스택 생성 → 새 리소스 사용(표준) → 템플릿 파일 업로드**에서 `server.yaml`을 고릅니다.
2. 스택 이름은 `deokjeompan`, **AdminUsername**에는 관리자로 쓸 아이디를 넣습니다. 나머지는 그대로 둡니다.
   - 예전에 만든 `deokjeompan-cd` 스택이 남아 있으면 **CreateOidcProvider**를 `false`로 바꿉니다.
3. 마지막 화면에서 IAM 승인을 체크하고 제출합니다. 여기서부터 요금이 나옵니다. (계속 켜 두면 한 달에 약 $21)
4. **CREATE_COMPLETE**가 되고 5분쯤 뒤 **출력** 탭의 `SiteUrl`을 엽니다. 바로 관리자 아이디로 가입합니다.
   - 작품은 처음 켜질 때 자동으로 채워집니다. (퀴즈가 있는 유명작 25개 + 이번 시즌 인기작 20개)
5. [저장소 변수](https://github.com/yoonsooho/deokjeompan/settings/variables/actions)에 출력 탭의 값을 넣습니다. 이제 머지하면 자동으로 배포됩니다.

| 저장소 변수 | 출력 탭 이름 |
|---|---|
| `SITE_HOST` | `VariableSiteHost` |
| `EC2_INSTANCE_ID` | `VariableInstanceId` |
| `AWS_DEPLOY_ROLE_ARN` | `VariableDeployRoleArn` |

## 내리기

남길 데이터가 있으면 먼저 `/admin?view=backup`에서 백업을 받습니다. ([backup.md](backup.md))

1. **CloudFormation → `deokjeompan` 스택 → 삭제**를 누릅니다. 서버, 디스크, 권한이 모두 지워집니다. **회원, 글, 리뷰도 사라지고 되돌릴 수 없습니다.**
2. 저장소 변수 `EC2_INSTANCE_ID`를 삭제합니다. 그러면 머지할 때 배포를 건너뜁니다.

콘솔에서 직접 만든 첫 서버(`i-01e5a865dd3edb2b4`)는 스택이 아니므로 EC2 화면에서 종료합니다.
