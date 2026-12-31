# 서버와 배포

- `aws/server.yaml`: 서버와 배포 권한을 한 번에 만드는 템플릿. `aws/cd-setup.yaml`: 직접 만든 첫 서버용 배포 권한.
- 배포 흐름은 `.github/workflows/ci.yml` → `.github/workflows/deploy.yml` → 서버에서 `deploy/server-deploy.sh`. 설명은 `docs/cd.md`, 올리고 내리는 순서는 `docs/server.md`.
- 액세스 키를 만들지 않는다. GitHub은 OIDC로 짧은 권한만 받고, 서버에는 SSM으로 명령한다.
- 돈이 들거나 데이터가 지워지는 일(서버 만들기, 종료)은 주인이 직접 한다.
- 템플릿을 고치면 `cfn-lint`로 확인한다.
